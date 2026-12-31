//! The icon beside the clock: what is left of the app when its window is hidden.

use std::panic::{AssertUnwindSafe, catch_unwind};

use tauri::menu::{Menu, MenuBuilder, MenuItem, SubmenuBuilder};
use tauri::tray::TrayIconBuilder;
use tauri::{AppHandle, Manager, Wry};

use crate::background::{self, Background};

const ID: &str = "main";
const OPEN: &str = "open";
const QUIT: &str = "quit";

/// Without a tray, opening the app again shows the window.
pub fn start(app: &AppHandle) {
    // not on the icon: the menu bar needs it too, also when there is no icon
    app.on_menu_event(|app, event| match event.id().as_ref() {
        OPEN => background::show(app),
        QUIT => background::quit(app),
        _ => {}
    });
    // on Linux, the library of the tray panics when the system does not have it
    match catch_unwind(AssertUnwindSafe(|| build(app))) {
        Ok(Ok(())) => {}
        Ok(Err(error)) => eprintln!("there is no tray icon: {error}"),
        Err(_) => eprintln!("there is no tray icon: this system has no library for it"),
    }
}

fn build(app: &AppHandle) -> tauri::Result<()> {
    let mut tray = TrayIconBuilder::with_id(ID)
        .tooltip("Horizon")
        .menu(&menu(app)?);
    if let Some(icon) = app.default_window_icon() {
        tray = tray.icon(icon.clone());
    }
    tray.build(app)?;
    Ok(())
}

/// Quit of the menu bar, and its keys. The one of the system stops the app at once, without a last save.
#[cfg(target_os = "macos")]
pub fn replace_quit(app: &AppHandle) -> tauri::Result<()> {
    let menu = Menu::default(app)?;
    if let Some(first) = menu.items()?.first().and_then(|item| item.as_submenu()) {
        // the last line of the menu of the app
        if let Some(line) = first.items()?.len().checked_sub(1) {
            first.remove_at(line)?;
        }
        first.append(&MenuItem::with_id(
            app,
            QUIT,
            "Quit Horizon",
            true,
            Some("Cmd+Q"),
        )?)?;
    }
    app.set_menu(menu)?;
    Ok(())
}

/// Shows the agents of now.
pub fn refresh(app: &AppHandle) {
    let Some(tray) = app.tray_by_id(ID) else {
        return;
    };
    if let Err(error) = menu(app).and_then(|menu| tray.set_menu(Some(menu))) {
        eprintln!("the menu of the tray is old: {error}");
    }
}

fn menu(app: &AppHandle) -> tauri::Result<Menu<Wry>> {
    let agents = app.state::<Background>().agents();
    let menu = MenuBuilder::new(app).text(OPEN, "Open Horizon").separator();
    if agents.is_empty() {
        let none = MenuItem::new(app, "No agent connected", false, None::<&str>)?;
        return menu.item(&none).separator().text(QUIT, "Quit").build();
    }
    let mut connected = SubmenuBuilder::new(app, "Connected agents");
    for name in &agents {
        connected = connected.item(&MenuItem::new(app, name, false, None::<&str>)?);
    }
    // the second step is the confirmation: the agents lose the app
    let quit = SubmenuBuilder::new(app, "Quit")
        .text(QUIT, quit_label(agents.len()))
        .build()?;
    menu.item(&connected.build()?)
        .separator()
        .item(&quit)
        .build()
}

fn quit_label(agents: usize) -> String {
    let agents = if agents == 1 {
        "1 agent".to_owned()
    } else {
        format!("{agents} agents")
    };
    format!("Disconnect {agents} and quit")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_confirmation_says_how_many_agents_lose_the_app() {
        assert_eq!(quit_label(1), "Disconnect 1 agent and quit");
        assert_eq!(quit_label(2), "Disconnect 2 agents and quit");
    }
}
