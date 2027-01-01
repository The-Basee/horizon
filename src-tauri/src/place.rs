//! The window opens over the whole screen. Made smaller, it is where it was, with its size: what is right on the screens
//! of today is a rule of `horizon-core`.

use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::time::Duration;

use horizon_core::window::{self, Rect, Screen, Seen, Spot, WindowPlace};
use tauri::async_runtime::{spawn, spawn_blocking};
use tauri::utils::config::WindowConfig;
use tauri::{
    AppHandle, LogicalPosition, LogicalSize, Manager, Monitor, PhysicalPosition, PhysicalSize,
    Position, WebviewWindow,
};

use crate::app::App;
use crate::error::AppError;

/// A drag tells each step: only the place where it ends is saved.
const STILL: Duration = Duration::from_millis(500);

#[derive(Default)]
pub struct Place {
    /// Goes up at each move, so that an older wait ends without an effect.
    moves: AtomicU64,
    /// It was shown once, over the whole screen. After that, the person decides.
    was_shown: AtomicBool,
}

/// Before the window is shown. When this fails, it opens as on the first day.
pub fn restore(window: &WebviewWindow, config: &WindowConfig) {
    if let Err(error) = try_restore(window, config) {
        eprintln!("the window did not get its place back: {error:?}");
    }
}

fn try_restore(window: &WebviewWindow, config: &WindowConfig) -> Result<(), AppError> {
    let failed = |error| AppError::internal(&error);
    let WindowPlace { spot, .. } = window::last(&*window.state::<App>().db()?)?;
    let screens = window.available_monitors().map_err(failed)?;
    let main = window.primary_monitor().map_err(failed)?;
    if let (Some(spot), Some(main)) = (spot, main.as_ref().or(screens.first())) {
        let main = screen(main);
        let screens: Vec<Screen> = screens.iter().map(screen).collect();
        let Spot { x, y, size, .. } = window::fit(spot, &screens, main, smallest(config));
        window.set_position(position(x, y)).map_err(failed)?;
        window
            .set_size(LogicalSize::new(size.width, size.height))
            .map_err(failed)?;
    }
    Ok(())
}

/// Call it each time the window is about to be shown, and not before: Windows shows a window that is maximised.
pub fn maximize_once(window: &WebviewWindow) -> tauri::Result<()> {
    let was_shown = window
        .state::<Place>()
        .was_shown
        .swap(true, Ordering::Relaxed);
    // the speed is compared at one size
    if !was_shown && !cfg!(feature = "perf") {
        window.maximize()?;
    }
    Ok(())
}

/// The window moved, or has another size.
pub fn changed(app: &AppHandle) {
    let app = app.clone();
    let turn = app.state::<Place>().moves.fetch_add(1, Ordering::Relaxed) + 1;
    spawn(async move {
        tokio::time::sleep(STILL).await;
        if app.state::<Place>().moves.load(Ordering::Relaxed) != turn {
            return;
        }
        // there, the window does not change between two questions
        let window = app.clone();
        if let Err(error) = app.run_on_main_thread(move || remember(&window)) {
            eprintln!("the place of the window was not saved: {error}");
        }
    });
}

/// Saves the place that the person sees. A window that is hidden, minimised or full screen keeps the one from before.
pub fn remember(app: &AppHandle) {
    let Some(window) = app.get_webview_window("main") else {
        return;
    };
    let seen = match seen(&window) {
        Ok(Some(seen)) => seen,
        Ok(None) => return,
        Err(error) => return eprintln!("the place of the window is not known: {error}"),
    };
    let smallest = app.config().app.windows.first().map(smallest);
    let app = app.clone();
    // a backup can hold the database for long, and the window does not wait for it
    spawn_blocking(move || {
        let saved = app.state::<App>().db().and_then(|db| {
            let smallest = smallest.unwrap_or(NO_SIZE);
            Ok(window::remember(&db, seen, smallest)?)
        });
        if let Err(error) = saved {
            eprintln!("the place of the window was not saved: {error:?}");
        }
    });
}

fn seen(window: &WebviewWindow) -> tauri::Result<Option<Seen>> {
    if !window.is_visible()? || window.is_minimized()? || window.is_fullscreen()? {
        return Ok(None);
    }
    let Some(monitor) = window.current_monitor()? else {
        return Ok(None);
    };
    let screen = screen(&monitor);
    if window.is_maximized()? {
        return Ok(Some(Seen::Maximized(screen)));
    }
    let scale = window.scale_factor()?;
    let size = window.inner_size()?.to_logical(scale);
    let Rect { x, y, .. } = rect(window.outer_position()?, PhysicalSize::default(), scale);
    Ok(Some(Seen::Normal(Spot {
        x,
        y,
        size: window::Size {
            width: size.width,
            height: size.height,
        },
        screen: screen.whole,
    })))
}

const NO_SIZE: window::Size = window::Size {
    width: 0.0,
    height: 0.0,
};

fn smallest(config: &WindowConfig) -> window::Size {
    window::Size {
        width: config.min_width.unwrap_or_default(),
        height: config.min_height.unwrap_or_default(),
    }
}

fn screen(monitor: &Monitor) -> Screen {
    let scale = monitor.scale_factor();
    let free = monitor.work_area();
    Screen {
        whole: rect(*monitor.position(), *monitor.size(), scale),
        free: rect(free.position, free.size, scale),
        scale: scale / pixels_in_unit(scale),
    }
}

/// Windows places windows in pixels. The others use points, which are the same on every screen, and `tao` multiplies them.
const fn pixels_in_unit(scale: f64) -> f64 {
    if cfg!(windows) { 1.0 } else { scale }
}

fn rect(position: PhysicalPosition<i32>, size: PhysicalSize<u32>, scale: f64) -> Rect {
    let unit = pixels_in_unit(scale);
    Rect {
        x: f64::from(position.x) / unit,
        y: f64::from(position.y) / unit,
        width: f64::from(size.width) / unit,
        height: f64::from(size.height) / unit,
    }
}

fn position(x: f64, y: f64) -> Position {
    if cfg!(windows) {
        PhysicalPosition::new(x, y).into()
    } else {
        LogicalPosition::new(x, y).into()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_place_is_the_same_after_it_is_read_and_set() {
        for scale in [1.0, 1.25, 2.0] {
            let at = PhysicalPosition::new(-1300, 75);
            let Rect { x, y, .. } = rect(at, PhysicalSize::default(), scale);
            assert_eq!(position(x, y).to_physical::<i32>(scale), at);
        }
    }
}
