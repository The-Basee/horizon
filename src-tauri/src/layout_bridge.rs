//! Asks the interface to draw a diagram for an agent. The layout and the drawing run in the web view, also while the
//! window is hidden.

use std::sync::{Mutex, PoisonError};
use std::time::Duration;

use horizon_core::agent::Drawn;
use horizon_core::model::ItemId;
use serde::Serialize;
use specta::Type;
use tauri::{AppHandle, Manager};
use tauri_specta::Event;
use tokio::sync::oneshot;
use tokio::time::{Instant, timeout_at};

use crate::error::{AppError, AppErrorCode};
use crate::events::DrawingRequested;

/// How long an agent waits for a picture, with every change that arrives meanwhile.
pub const PATIENCE: Duration = Duration::from_secs(5);

/// A page that works reads its requests at once. One that does not by then has stopped.
const STOPPED: Duration = Duration::from_secs(2);

/// A diagram to draw. It stays in the list until it is answered, so a page that loads again finds it.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Type)]
pub struct DrawingRequest {
    pub id: u32,
    pub diagram_id: ItemId,
}

/// What the page is told.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Call {
    Draw,
    /// It stopped: load it again.
    Reload,
}

struct Waiting {
    request: DrawingRequest,
    is_read: bool,
    answer: oneshot::Sender<Option<Drawn>>,
}

#[derive(Default)]
struct State {
    last: u32,
    waiting: Vec<Waiting>,
    /// The page has asked for its requests once: before, it is still loading.
    is_loaded: bool,
}

pub struct Bridge {
    state: Mutex<State>,
    call: Box<dyn Fn(Call) + Send + Sync>,
    stopped: Duration,
}

impl Bridge {
    fn new(call: impl Fn(Call) + Send + Sync + 'static) -> Self {
        Self {
            state: Mutex::default(),
            call: Box::new(call),
            stopped: STOPPED,
        }
    }

    pub fn to_window(app: &AppHandle) -> Self {
        let app = app.clone();
        Self::new(move |call| {
            let done = match call {
                Call::Draw => DrawingRequested.emit(&app),
                Call::Reload => match app.get_webview_window("main") {
                    // on the screen, the page may only be busy, and hold a text that is not saved
                    Some(window) if !window.is_visible().unwrap_or(true) => window.reload(),
                    _ => Ok(()),
                },
            };
            if let Err(error) = done {
                eprintln!("the interface was not asked for a picture: {error}");
            }
        })
    }

    fn with<T>(&self, action: impl FnOnce(&mut State) -> T) -> T {
        action(&mut self.state.lock().unwrap_or_else(PoisonError::into_inner))
    }

    /// What is not answered yet. Reading it says that the page works.
    pub fn requests(&self) -> Vec<DrawingRequest> {
        self.with(|state| {
            state.is_loaded = true;
            // an agent that left waits for nothing
            state.waiting.retain(|one| !one.answer.is_closed());
            for one in &mut state.waiting {
                one.is_read = true;
            }
            state
                .waiting
                .iter()
                .map(|one| one.request.clone())
                .collect()
        })
    }

    /// Ignored when nobody waits for it any more.
    pub fn answer(&self, id: u32, drawn: Option<Drawn>) {
        let found = self.with(|state| {
            let at = state.waiting.iter().position(|one| one.request.id == id)?;
            Some(state.waiting.swap_remove(at))
        });
        if let Some(waiting) = found {
            let _ = waiting.answer.send(drawn);
        }
    }

    /// The diagram as it is now, drawn by the page.
    ///
    /// # Errors
    /// `LAYOUT_TIMEOUT` after `deadline`, or `INTERNAL` when the layout failed.
    pub async fn draw(&self, diagram_id: ItemId, deadline: Instant) -> Result<Drawn, AppError> {
        let (answer, mut drawn) = oneshot::channel();
        let (id, was_loaded) = self.with(|state| {
            state.last = state.last.wrapping_add(1);
            let request = DrawingRequest {
                id: state.last,
                diagram_id,
            };
            state.waiting.push(Waiting {
                request,
                is_read: false,
                answer,
            });
            (state.last, state.is_loaded)
        });
        (self.call)(Call::Draw);

        let stopped = deadline.min(Instant::now() + self.stopped);
        let mut found = timeout_at(stopped, &mut drawn).await;
        if found.is_err() {
            let is_read = self.with(|state| {
                (state.waiting.iter()).any(|one| one.request.id == id && one.is_read)
            });
            if was_loaded && !is_read {
                (self.call)(Call::Reload);
            }
            found = timeout_at(deadline, &mut drawn).await;
        }
        match found {
            Ok(Ok(Some(drawn))) => Ok(drawn),
            Ok(Ok(None) | Err(_)) => Err(AppError::new(
                AppErrorCode::Internal,
                "this diagram could not be placed. The changes are saved: try again, or change the diagram",
            )),
            Err(_) => {
                self.with(|state| state.waiting.retain(|one| one.request.id != id));
                Err(AppError::new(
                    AppErrorCode::LayoutTimeout,
                    "the diagram was not drawn in time. The changes are saved: try again",
                ))
            }
        }
    }
}

#[cfg(test)]
pub mod tests {
    use std::sync::{Arc, Weak};

    use tauri::async_runtime::block_on;

    use super::*;

    /// A page that draws each request at once with `draw`.
    pub fn page(draw: impl Fn(ItemId) -> Option<Drawn> + Send + Sync + 'static) -> Arc<Bridge> {
        Arc::new_cyclic(|bridge: &Weak<Bridge>| {
            let bridge = bridge.clone();
            Bridge::new(move |_| {
                if let Some(bridge) = bridge.upgrade() {
                    for DrawingRequest { id, diagram_id } in bridge.requests() {
                        bridge.answer(id, draw(diagram_id));
                    }
                }
            })
        })
    }

    /// What the page was told, when it never answers.
    fn silent() -> (Bridge, Arc<Mutex<Vec<Call>>>) {
        let calls = Arc::new(Mutex::new(Vec::new()));
        let told = calls.clone();
        let mut bridge = Bridge::new(move |call| told.lock().unwrap().push(call));
        bridge.stopped = Duration::from_millis(10);
        (bridge, calls)
    }

    fn soon() -> Instant {
        Instant::now() + Duration::from_millis(60)
    }

    fn diagram() -> ItemId {
        ItemId::try_from("01931b9e-7c1a-7000-8000-000000000001".to_owned()).unwrap()
    }

    fn drawn(revision: u32) -> Drawn {
        Drawn {
            revision,
            svg: String::new(),
            defects: Vec::new(),
        }
    }

    #[test]
    fn the_page_answers() {
        let bridge = page(|_| Some(drawn(4)));

        let answer = block_on(bridge.draw(diagram(), soon()));

        assert_eq!(answer.unwrap(), drawn(4));
        assert_eq!(bridge.requests(), []);
    }

    #[test]
    fn a_layout_that_fails_is_not_a_timeout() {
        let error = block_on(page(|_| None).draw(diagram(), soon())).unwrap_err();

        assert_eq!(error.code, AppErrorCode::Internal);
        assert!(error.message.contains("The changes are saved"));
    }

    #[test]
    fn a_page_that_stopped_is_loaded_again_once() {
        let (bridge, calls) = silent();
        // it worked before
        bridge.requests();

        let error = block_on(bridge.draw(diagram(), soon())).unwrap_err();

        assert_eq!(error.code, AppErrorCode::LayoutTimeout);
        assert_eq!(*calls.lock().unwrap(), [Call::Draw, Call::Reload]);
        // nobody waits for it any more
        assert_eq!(bridge.requests(), []);
    }

    #[test]
    fn a_page_that_is_still_loading_is_left_alone() {
        let (bridge, calls) = silent();

        block_on(bridge.draw(diagram(), soon())).unwrap_err();

        assert_eq!(*calls.lock().unwrap(), [Call::Draw]);
    }

    #[test]
    fn a_page_that_loads_again_finds_what_is_asked() {
        let bridge = Arc::new_cyclic(|bridge: &Weak<Bridge>| {
            let bridge = bridge.clone();
            let mut new = Bridge::new(move |call| {
                if call == Call::Reload
                    && let Some(bridge) = bridge.upgrade()
                {
                    let request = &bridge.requests()[0];
                    bridge.answer(request.id, Some(drawn(1)));
                }
            });
            new.stopped = Duration::from_millis(10);
            new
        });
        bridge.requests();

        let deadline = Instant::now() + PATIENCE;
        assert_eq!(
            block_on(bridge.draw(diagram(), deadline)).unwrap(),
            drawn(1)
        );
    }
}
