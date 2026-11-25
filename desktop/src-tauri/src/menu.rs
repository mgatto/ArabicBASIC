//! The native menu. The page describes it (it owns the interface text, in Arabic and English) and
//! this builds it; choosing an item sends its id back to the page as a `menu` event.

use serde::Deserialize;
use std::collections::HashMap;
use std::sync::Mutex;
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem, Submenu};
use tauri::{AppHandle, Wry};

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MenuModel {
    pub menus: Vec<MenuSpec>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MenuSpec {
    pub label: String,
    pub items: Vec<ItemSpec>,
}

#[derive(Debug, Deserialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum ItemSpec {
    #[serde(rename_all = "camelCase")]
    Item {
        id: String,
        label: String,
        accelerator: Option<String>,
        enabled: Option<bool>,
    },
    Separator,
    #[serde(rename_all = "camelCase")]
    Predefined {
        item: String,
        label: Option<String>,
    },
}

/// The items that can be switched on and off, by id.
#[derive(Default)]
pub struct MenuItems(pub Mutex<HashMap<String, MenuItem<Wry>>>);

/// Builds the menu from the page's description, and remembers the items that have an id.
pub fn build(app: &AppHandle, model: &MenuModel, items: &MenuItems) -> Result<Menu<Wry>, String> {
    let mut by_id = HashMap::new();
    let menu = Menu::new(app).map_err(|e| e.to_string())?;

    for spec in &model.menus {
        let submenu = Submenu::new(app, &spec.label, true).map_err(|e| e.to_string())?;
        for item in &spec.items {
            match item {
                ItemSpec::Item {
                    id,
                    label,
                    accelerator,
                    enabled,
                } => {
                    let entry = MenuItem::with_id(app, id, label, enabled.unwrap_or(true), accelerator.as_deref())
                        .map_err(|e| e.to_string())?;
                    submenu.append(&entry).map_err(|e| e.to_string())?;
                    by_id.insert(id.clone(), entry);
                }
                ItemSpec::Separator => {
                    let separator = PredefinedMenuItem::separator(app).map_err(|e| e.to_string())?;
                    submenu.append(&separator).map_err(|e| e.to_string())?;
                }
                ItemSpec::Predefined { item, label } => {
                    let entry = predefined(app, item, label.as_deref())?;
                    submenu.append(&entry).map_err(|e| e.to_string())?;
                }
            }
        }
        menu.append(&submenu).map_err(|e| e.to_string())?;
    }

    *items.0.lock().unwrap() = by_id;
    Ok(menu)
}

fn predefined(app: &AppHandle, name: &str, label: Option<&str>) -> Result<PredefinedMenuItem<Wry>, String> {
    let made = match name {
        "undo" => PredefinedMenuItem::undo(app, label),
        "redo" => PredefinedMenuItem::redo(app, label),
        "cut" => PredefinedMenuItem::cut(app, label),
        "copy" => PredefinedMenuItem::copy(app, label),
        "paste" => PredefinedMenuItem::paste(app, label),
        "selectAll" => PredefinedMenuItem::select_all(app, label),
        "minimize" => PredefinedMenuItem::minimize(app, label),
        "closeWindow" => PredefinedMenuItem::close_window(app, label),
        "hide" => PredefinedMenuItem::hide(app, label),
        "hideOthers" => PredefinedMenuItem::hide_others(app, label),
        "showAll" => PredefinedMenuItem::show_all(app, label),
        "quit" => PredefinedMenuItem::quit(app, label),
        other => return Err(format!("unknown predefined menu item {other:?}")),
    };
    made.map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_the_page_description() {
        let model: MenuModel = serde_json::from_str(
            r#"{"menus":[{"label":"ملف","items":[
                {"kind":"item","id":"save","label":"حفظ","accelerator":"CmdOrCtrl+S","enabled":false},
                {"kind":"separator"},
                {"kind":"predefined","item":"copy","label":"نسخ"},
                {"kind":"predefined","item":"selectAll"}
            ]}]}"#,
        )
        .unwrap();

        assert_eq!(model.menus.len(), 1);
        assert_eq!(model.menus[0].label, "ملف");
        assert!(matches!(
            &model.menus[0].items[0],
            ItemSpec::Item { id, accelerator: Some(a), enabled: Some(false), .. } if id == "save" && a == "CmdOrCtrl+S"
        ));
        assert!(matches!(model.menus[0].items[1], ItemSpec::Separator));
        assert!(matches!(
            &model.menus[0].items[3],
            ItemSpec::Predefined { label: None, .. }
        ));
    }

    #[test]
    fn refuses_an_unknown_kind() {
        assert!(serde_json::from_str::<MenuModel>(r#"{"menus":[{"label":"x","items":[{"kind":"script"}]}]}"#).is_err());
    }
}
