# What checks each Must requirement of V0

Each Must requirement of [PRD V0](../PRD-V0.md) §5, and a test that fails when it breaks. **By hand** is a line to check before a release.
**Open** is a requirement that V0 does not meet: no release without a decision of the team in PRD V0 §13.

`src/test/coverage.test.ts` fails when a requirement is missing here, or when a test named here is gone.

| Requirement | Checked by |
|---|---|
| FR-EDT-001 | `src/features/editor/add/add-component.test.tsx` › `places and selects a PostgreSQL component with A, postg, Enter` |
| FR-EDT-002 | `src/features/editor/panel/details-panel.test.tsx` › `changes the icon on the canvas, and not the name`, `src/components/components.test.tsx` › `shows the name, the subtitle and the state of a component` |
| FR-EDT-003 | `src/features/editor/draw/link.test.tsx` › `links two components with the arrow, and then writes on the link`, `src/features/editor/draw/link.test.tsx` › `links with the keyboard, and deletes the link` |
| FR-EDT-004 | `src/scene/scene.test.tsx` › `matches the reference picture of the design`, `src/scene/arrow-path.test.ts` › `are at both ends of a two-way arrow` |
| FR-EDT-005 | `src/features/editor/groups/groups.test.ts` › `nests a group, but never in itself or in what it holds`, `src/features/editor/groups/groups.test.ts` › `free_color` |
| FR-EDT-006 | `crates/horizon-core/src/ops/apply_tests.rs` › `undo_restores_exactly`, `src/features/editor/selection/editing.test.tsx` › `undo_names_agent` |
| FR-EDT-007 | **Open.** Only the dark theme exists, as the owner asked. `src/scene/contrast.test.ts` › `passes 4.5:1 in` covers it. The release needs a decision in PRD V0 §13 |
| FR-EDT-008 | `src/features/editor/canvas/canvas.test.tsx` › `shows the title over the diagram and the legend under it, without a new layout` |
| FR-EDT-009 | `src/features/editor/canvas/selection-box.test.tsx` › `selects with a box, without the arrows, and does not move the board`, `src/features/editor/selection/editing.test.tsx` › `copies to another project, with the connections and the images, and new ids`, `src/features/editor/canvas/viewport.test.ts` › `shows the whole diagram in the middle` |
| FR-LAY-001 | `src/features/editor/canvas/canvas.test.tsx` › `computes a layout that is missing or old, and saves it with its revision` |
| FR-LAY-002 | `benchmarks/layout.test.ts` › `has no defect in 100 random diagrams` |
| FR-LAY-003 | `benchmarks/layout.test.ts` › `%s has no defect` |
| FR-LAY-004 | `src/layout/pins.test.ts` › `pin_on_drop`, `src/features/editor/canvas/arrange.test.tsx` › `says and shows that a component is pinned` |
| FR-LAY-005 | `benchmarks/changes.test.ts` › `moves fewer than 20 % of the components in at least 80 % of the changes` |
| FR-LAY-006 | `src/features/editor/canvas/arrange.test.tsx` › `pin_survives_tidy`, `src/features/editor/canvas/arrange.test.tsx` › `can release what is pinned when it tidies up` |
| FR-LAY-007 | `src/features/editor/tidy/tidy.test.tsx` › `asks about the pins after a new direction, and can release them` |
| FR-LAY-009 | `src/layout/pins.test.ts` › `keeps two pins on top of each other, and Fix moves one of them`, `src/features/editor/canvas/arrange.test.tsx` › `shows two pins on top of each other, and Fix moves one of them` |
| FR-KIT-001 | `kit/build/src/kit.rs` › `first_packs_are_complete`, `crates/horizon-core/src/kit/tests.rs` › `coverage_is_valid` |
| FR-KIT-002 | `crates/horizon-core/src/kit/tests.rs` › `table_of_searches`, `crates/horizon-core/src/kit/tests.rs` › `a_typing_error_is_in_the_first_three` |
| FR-KIT-003 | `kit/build/src/picture.rs` › `an_icon_that_cannot_be_read_gets_a_background` |
| FR-KIT-004 | `kit/build/src/picture.rs` › `visual_size_within_10_percent` |
| FR-KIT-005 | `kit/build/src/kit.rs` › `missing_licence_fails`, `src/features/kit/browser/kit.test.tsx` › `shows the licence, the source and the owner of an icon` |
| FR-KIT-006 | `src/features/editor/add/add-component.test.tsx` › `keeps a name that does not exist, as a generic component`, `src/features/editor/add/add-component.test.tsx` › `opens the images of the project when no icon has the name` |
| FR-KIT-007 | **By hand:** network off, search the kit |
| FR-IMP-001 | `src/features/kit/import/import-dialog.test.tsx` › `adds what is dropped or pasted, but not a text pasted in a field`, `crates/horizon-core/src/import/tests.rs` › `usual_files_are_accepted` |
| FR-IMP-002 | `crates/horizon-core/src/import/tests.rs` › `an_image_is_found_by_its_new_names`, `src-tauri/src/agent_socket.rs` › `import_then_use` |
| FR-IMP-003 | `crates/horizon-core/src/kit/tests.rs` › `five_thousand_in_30_ms` |
| FR-IMP-004 | `crates/horizon-core/src/import/tests.rs` › `attacks_are_cleaned_or_refused_and_nothing_is_read_or_sent`, `e2e/import.test.ts` › `imports a logo, uses it, and refuses an attack` |
| FR-IMP-005 | `crates/horizon-core/src/import/tests.rs` › `a_file_that_is_not_an_image_says_why`, `crates/horizon-core/src/import/tests.rs` › `a_large_file_is_read_only_up_to_its_refusal` |
| FR-IMP-006 | `src/features/editor/add/operations.test.ts` › `gives an illustration its own form`, `src/features/editor/canvas/drop-target.test.ts` › `changes one icon, or adds a component for each image up to the limit` |
| FR-DOC-001 | `src/features/editor/views/views.test.tsx` › `shows the diagram, the document, or both` |
| FR-DOC-002 | `crates/horizon-core/src/document/mod.rs` › `exact_bytes`, `e2e/folder.test.ts` › `follows the files of a linked folder, and keeps both sides of a conflict` |
| FR-DOC-003 | `src/features/document/document-page.test.tsx` › `opens as GitHub shows it`, `src/features/document/preview/preview.test.tsx` › `shows tables and checklists, and Mermaid as code` |
| FR-DOC-004 | `src/features/document/document-page.test.tsx` › `creates the outline, ready to be edited`, `crates/horizon-core/src/document/mod.rs` › `the_outline_is_written_once` |
| FR-DOC-005 | `crates/horizon-core/src/sync/tests.rs` › `an_existing_document_becomes_the_one_of_the_project_and_is_not_touched` |
| FR-DOC-006 | `crates/horizon-core/src/sync/tests.rs` › `the_picture_is_written_when_it_changed`, `src/features/document/preview/preview.test.tsx` › `shows the diagram as it is now` |
| FR-EXP-001 | `crates/horizon-core/src/export/tests.rs` › `png_size_is_exact`, `crates/horizon-core/src/export/tests.rs` › `svg_has_no_text_or_link`, `crates/horizon-core/src/export/pdf.rs` › `page_size` |
| FR-EXP-002 | `src/features/export/export.test.tsx` › `copies everything at 2× with the keyboard, in one step` |
| FR-EXP-003 | `crates/horizon-core/src/export/tests.rs` › `transparent_background`. **Open** for the light theme: see FR-EDT-007 |
| FR-EXP-004 | `crates/horizon-core/src/export/tests.rs` › `svg_has_no_text_or_link`, `crates/horizon-core/src/export/tests.rs` › `a_file_of_the_computer_is_never_read` |
| FR-EXP-005 | `src/features/export/export.test.tsx` › `exports the selection only, and says what is left out` |
| FR-MCP-001 | `crates/horizon-mcp/tests/link.rs` › `handshake_and_stdout_only_protocol` |
| FR-MCP-002 | `crates/horizon-mcp/src/tools/mod.rs` › `tool_list_snapshot`, `e2e/agent.test.ts` › `lets an agent start the app and draw, and the person sees it` |
| FR-MCP-003 | `crates/horizon-core/src/agent/tests.rs` › `position_refused`, `crates/horizon-core/src/ops/apply_tests.rs` › `an_agent_never_places_anything` |
| FR-MCP-004 | `crates/horizon-core/src/ops/apply_tests.rs` › `all_or_nothing`, `crates/horizon-core/src/agent/tests.rs` › `one_undo_for_the_batch` |
| FR-MCP-005 | `crates/horizon-core/src/agent/tests.rs` › `unknown_icon_suggests` |
| FR-MCP-006 | `src/stores/diagram-store.test.ts` › `shows a change made by an agent without a reload`, `e2e/agent.test.ts` › `lets an agent start the app and draw, and the person sees it` |
| FR-MCP-007 | `src/layout/pins.test.ts` › `pin_survives_agent_batch`, `crates/horizon-core/src/agent/tests.rs` › `tidy_keeps_pins` |
| FR-MCP-008 | `src-tauri/src/agent_socket.rs` › `export_needs_a_folder_and_a_plain_name`, `crates/horizon-core/src/sync/exported.rs` › `path_symlink` |
| FR-MCP-009 | `src/features/agents/agents.test.tsx` › `copies the command of a client`, `src-tauri/src/agents.rs` › `quotes_json` |
| FR-APP-001 | **By hand:** `release.yml` installs and uses each installer. Started by a person, because its minutes are paid |
| FR-APP-002 | **By hand:** network off, flow 1 from the install to the export |
| FR-APP-003 | **By hand:** open the app twice: the first window comes to the front |
| FR-APP-004 | `crates/horizon-mcp/tests/link.rs` › `starts_app_once`, `e2e/agent.test.ts` › `lets an agent start the app and draw, and the person sees it` |
| FR-APP-005 | `src-tauri/src/tray.rs` › `the_confirmation_says_how_many_agents_lose_the_app`. **By hand:** close the window with an agent connected, find the icon, quit |
| FR-APP-006 | `src/features/document/document-page.test.tsx` › `saves_before_close` |
| FR-DAT-001 | `crates/horizon-core/src/db/tests.rs` › `creates_latest` |
| FR-DAT-002 | `crates/horizon-core/src/db/tests.rs` › `survives_kill`, `crates/horizon-core/src/ops/apply_tests.rs` › `all_or_nothing` |
| FR-DAT-003 | `crates/horizon-core/src/db/tests.rs` › `backup_before_upgrade`, `crates/horizon-core/src/db/tests.rs` › `upgrade_is_atomic` |
| FR-DAT-004 | `crates/horizon-core/src/sync/tests.rs` › `diff_is_minimal_and_only_known_files_are_written` |
| FR-DAT-005 | `crates/horizon-core/src/sync/tests.rs` › `external_edit_loads_as_one_batch_and_keeps_its_own_spaces`, `crates/horizon-core/src/sync/tests.rs` › `conflict_keeps_both` |
| FR-DAT-006 | `crates/horizon-core/src/sync/tests.rs` › `opened_on_another_computer_it_is_the_same_with_its_images` |
| NFR-APP-001 | **By hand:** `node scripts/perf.mjs` on the reference laptop |
| NFR-APP-002 | **By hand:** `node scripts/perf.mjs` on the reference laptop |
| NFR-APP-003 | **By hand:** `release.yml` refuses an installer that is too large |
| NFR-APP-004 | `src-tauri/src/lib.rs` › `the_window_is_allowed_exactly_the_commands` |
| NFR-APP-005 | `e2e/forced-stop.test.ts` › `loses nothing when it is stopped by force`, `crates/horizon-core/src/db/tests.rs` › `survives_kill` |
