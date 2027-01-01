//! Where the window was, and where it opens.

use serde::{Deserialize, Serialize};

use crate::db::{Db, DbError};
use crate::settings;

const KEY: &str = "window";

/// In the unit in which the system places windows: pixels on Windows, points elsewhere.
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct Rect {
    pub x: f64,
    pub y: f64,
    pub width: f64,
    pub height: f64,
}

/// In points on every system: the same size to the eye on a screen of another scale.
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct Size {
    pub width: f64,
    pub height: f64,
}

/// A window that is not maximised.
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct Spot {
    pub x: f64,
    pub y: f64,
    pub size: Size,
    /// The whole screen it was on.
    pub screen: Rect,
}

/// What the app remembers of its window.
#[derive(Debug, Clone, Copy, Default, PartialEq, Serialize, Deserialize)]
pub struct WindowPlace {
    /// Where it goes when it is no longer maximised. `None` when it was never seen so.
    pub spot: Option<Spot>,
    pub is_maximized: bool,
}

/// A screen that is there now.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Screen {
    pub whole: Rect,
    /// Without the bars of the system.
    pub free: Rect,
    /// How many units of a [`Rect`] make a point.
    pub scale: f64,
}

/// What the person sees of the window.
#[derive(Debug, Clone, Copy, PartialEq)]
pub enum Seen {
    Normal(Spot),
    Maximized(Screen),
}

/// How much of the top of the window has to be on a screen, in points: less cannot be taken and moved.
const HANDLE: Size = Size {
    width: 100.0,
    height: 32.0,
};

/// # Errors
/// When the database cannot be read.
pub fn last(db: &Db) -> Result<WindowPlace, DbError> {
    db.read(|db| Ok(settings::read(db, KEY)?.unwrap_or_default()))
}

/// A maximised window keeps the size from before, on the screen where it is now.
///
/// # Errors
/// When the database cannot be written.
pub fn remember(db: &Db, seen: Seen, smallest: Size) -> Result<(), DbError> {
    db.write(|db| {
        let place = match seen {
            Seen::Normal(spot) => WindowPlace {
                spot: Some(spot),
                is_maximized: false,
            },
            Seen::Maximized(screen) => {
                let before: WindowPlace = settings::read(db, KEY)?.unwrap_or_default();
                WindowPlace {
                    spot: before
                        .spot
                        .map(|spot| fit(spot, &[screen], screen, smallest)),
                    is_maximized: true,
                }
            }
        };
        settings::write(db, KEY, &place)
    })
}

/// Where the window opens. It keeps its place when its screen is still there and its top can be taken, and is otherwise in
/// the middle of `main`. It is never larger than its screen, nor smaller than `smallest`.
#[must_use]
pub fn fit(spot: Spot, screens: &[Screen], main: Screen, smallest: Size) -> Spot {
    let screen = screens
        .iter()
        .find(|screen| is_same(screen.whole, spot.screen))
        // the window can be on two screens
        .filter(|_| screens.iter().any(|screen| can_be_taken(spot, *screen)));
    let Screen { whole, free, scale } = *screen.unwrap_or(&main);
    let size = Size {
        width: spot.size.width.max(smallest.width).min(free.width / scale),
        height: spot
            .size
            .height
            .max(smallest.height)
            .min(free.height / scale),
    };
    let (x, y) = if screen.is_none() {
        (
            free.x + (free.width - size.width * scale) / 2.0,
            free.y + (free.height - size.height * scale) / 2.0,
        )
    } else {
        // what had to be made smaller takes the whole side of the screen
        (
            if size.width < spot.size.width {
                free.x
            } else {
                spot.x
            },
            if size.height < spot.size.height {
                free.y
            } else {
                spot.y
            },
        )
    };
    Spot {
        x,
        y,
        size,
        screen: whole,
    }
}

fn is_same(a: Rect, b: Rect) -> bool {
    [a.x - b.x, a.y - b.y, a.width - b.width, a.height - b.height]
        .iter()
        .all(|difference| difference.abs() < 1.0)
}

fn can_be_taken(spot: Spot, Screen { free, scale, .. }: Screen) -> bool {
    let handle = HANDLE.height * scale;
    let seen = (spot.x + spot.size.width * scale).min(free.x + free.width) - spot.x.max(free.x);
    seen >= HANDLE.width * scale
        && spot.y >= free.y - handle / 2.0
        && spot.y + handle <= free.y + free.height
}

#[cfg(test)]
mod tests {
    use super::*;

    const fn rect(x: f64, y: f64, width: f64, height: f64) -> Rect {
        Rect {
            x,
            y,
            width,
            height,
        }
    }
    const fn spot(screen: Screen, x: f64, y: f64, width: f64, height: f64) -> Spot {
        Spot {
            x,
            y,
            size: Size { width, height },
            screen: screen.whole,
        }
    }
    const SMALLEST: Size = Size {
        width: 640.0,
        height: 480.0,
    };
    /// Under a bar of 25.
    const MAIN: Screen = Screen {
        whole: rect(0.0, 0.0, 1440.0, 900.0),
        free: rect(0.0, 25.0, 1440.0, 875.0),
        scale: 1.0,
    };
    /// On its left.
    const SECOND: Screen = Screen {
        whole: rect(-1920.0, 0.0, 1920.0, 1080.0),
        free: rect(-1920.0, 0.0, 1920.0, 1080.0),
        scale: 1.0,
    };
    /// Windows at 200 %: its pixels are twice as many as its points.
    const SHARP: Screen = Screen {
        whole: rect(0.0, 0.0, 3840.0, 2160.0),
        free: rect(0.0, 0.0, 3840.0, 2080.0),
        scale: 2.0,
    };

    #[test]
    fn a_window_that_can_be_taken_keeps_its_size_and_place() {
        for place in [
            spot(MAIN, 100.0, 80.0, 900.0, 600.0),
            spot(SECOND, -1500.0, 200.0, 900.0, 600.0),
            // a part of it is out of the screen, where the person put it
            spot(MAIN, 1300.0, 600.0, 900.0, 600.0),
            // on both, and its top is on the other one
            spot(MAIN, -890.0, 30.0, 900.0, 600.0),
        ] {
            assert_eq!(fit(place, &[MAIN, SECOND], MAIN, SMALLEST), place);
        }
    }

    #[test]
    fn a_window_of_a_screen_that_left_is_in_the_middle_of_the_main_one() {
        let middle = spot(MAIN, 270.0, 162.5, 900.0, 600.0);
        let large = Screen {
            whole: rect(0.0, 0.0, 2560.0, 1440.0),
            ..MAIN
        };
        for place in [
            spot(SECOND, -1500.0, 200.0, 900.0, 600.0),
            // a corner of it would be on the one that is left
            spot(large, 1300.0, 600.0, 900.0, 600.0),
            // its screen is there, but not its top
            spot(MAIN, 200.0, -700.0, 900.0, 600.0),
            spot(MAIN, 200.0, 890.0, 900.0, 600.0),
            spot(MAIN, 1400.0, 200.0, 900.0, 600.0),
        ] {
            assert_eq!(fit(place, &[MAIN], MAIN, SMALLEST), middle, "{place:?}");
        }
    }

    #[test]
    fn a_window_is_never_larger_than_its_screen_nor_smaller_than_the_least() {
        let large = spot(SECOND, -1900.0, 100.0, 1900.0, 1000.0);
        assert_eq!(
            fit(large, &[MAIN], MAIN, SMALLEST),
            spot(MAIN, 0.0, 25.0, 1440.0, 875.0)
        );
        assert_eq!(
            fit(
                spot(MAIN, 50.0, 50.0, 2000.0, 600.0),
                &[MAIN],
                MAIN,
                SMALLEST
            ),
            spot(MAIN, 0.0, 50.0, 1440.0, 600.0)
        );
        assert_eq!(
            fit(
                spot(MAIN, 50.0, 50.0, 200.0, 200.0),
                &[MAIN],
                MAIN,
                SMALLEST
            ),
            spot(MAIN, 50.0, 50.0, 640.0, 480.0)
        );
    }

    #[test]
    fn a_window_has_the_same_size_to_the_eye_on_a_screen_of_another_scale() {
        assert_eq!(
            fit(
                spot(SHARP, 400.0, 400.0, 900.0, 600.0),
                &[MAIN],
                MAIN,
                SMALLEST
            )
            .size,
            Size {
                width: 900.0,
                height: 600.0
            }
        );
        assert_eq!(
            fit(
                spot(SECOND, -1500.0, 0.0, 900.0, 600.0),
                &[SHARP],
                SHARP,
                SMALLEST
            ),
            spot(SHARP, 1020.0, 440.0, 900.0, 600.0)
        );
    }

    #[test]
    fn a_maximised_window_remembers_its_size_from_before_and_its_screen() {
        let folder = tempfile::tempdir().unwrap();
        let db = Db::open(folder.path()).unwrap();
        assert_eq!(last(&db).unwrap(), WindowPlace::default());

        let before = spot(MAIN, 10.0, 50.0, 900.0, 600.0);
        remember(&db, Seen::Normal(before), SMALLEST).unwrap();
        remember(&db, Seen::Maximized(MAIN), SMALLEST).unwrap();
        drop(db);
        let db = Db::open(folder.path()).unwrap();
        let maximized = WindowPlace {
            spot: Some(before),
            is_maximized: true,
        };
        assert_eq!(last(&db).unwrap(), maximized);

        // moved to the other screen without leaving that state
        remember(&db, Seen::Maximized(SECOND), SMALLEST).unwrap();
        let moved = WindowPlace {
            spot: Some(spot(SECOND, -1410.0, 240.0, 900.0, 600.0)),
            is_maximized: true,
        };
        assert_eq!(last(&db).unwrap(), moved);
    }

    #[test]
    fn a_value_that_cannot_be_read_is_forgotten() {
        let folder = tempfile::tempdir().unwrap();
        let db = Db::open(folder.path()).unwrap();
        db.write(|db| settings::write(db, KEY, &"of another version"))
            .unwrap();

        assert_eq!(last(&db).unwrap(), WindowPlace::default());
    }
}
