//! A pinch on a touchpad, on Linux. `WebKitGTK` makes the whole page larger with it, before the page hears of it.

use gtk::gdk::EventTouchpadPinch;
use gtk::glib::Propagation;
use gtk::prelude::WidgetExt;
use tauri::WebviewWindow;

/// Keeps the pinch from the page, and gives it to the interface as the gesture that macOS has: only the canvas uses it.
pub fn give_to_canvas(window: &WebviewWindow) {
    let page = window.clone();
    let connected = window.with_webview(move |webview| {
        webview.inner().connect_event(move |_, event| {
            let Some(pinch) = event.downcast_ref::<EventTouchpadPinch>() else {
                return Propagation::Proceed;
            };
            // the phases of GDK. The last ones do not have the size
            let kind = match pinch.as_ref().phase {
                0 => "gesturestart",
                1 => "gesturechange",
                _ => return Propagation::Stop,
            };
            let ((x, y), scale) = (pinch.position(), pinch.scale());
            let sent = page.eval(format!(
                "(document.elementFromPoint({x}, {y}) ?? document.body).dispatchEvent(Object.assign(
                    new Event('{kind}', {{ bubbles: true, cancelable: true }}),
                    {{ clientX: {x}, clientY: {y}, scale: {scale} }},
                ))"
            ));
            if let Err(error) = sent {
                eprintln!("a pinch did not reach the canvas: {error}");
            }
            Propagation::Stop
        });
    });
    if let Err(error) = connected {
        eprintln!("a pinch changes the size of the whole app: {error}");
    }
}
