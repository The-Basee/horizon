# Benchmark

20 reference architectures: the exam of the layout, before and after every change. All are invented; `l1-multi-agent` stands in
for the diagram of the team's Eraser screenshot, from its description in the issue: 26 components, 5 groups, long-distance connections. The target is zero defects
([domain rules](../guides/general/domain-rules.md#layout)).

Each file is a [`diagram.json`](../docs/contract.md#diagramjson) with no pinned position. [`index.json`](index.json) is not a diagram: it
gives the size of each file and the difficulties it covers.

<!-- table -->
| File | Components | Connections | What it is | Covers |
| --- | --- | --- | --- | --- |
| [s1-web-api-db](s1-web-api-db.json) | 5 | 4 | Web, API and database: the simplest case |  |
| [s2-serverless](s2-serverless.json) | 7 | 7 | Serverless: a chain with branches |  |
| [s3-mobile-backend](s3-mobile-backend.json) | 8 | 9 | Mobile and backend, with a two-way connection |  |
| [s4-cicd](s4-cicd.json) | 8 | 9 | CI/CD: circular connections | `loop` |
| [s5-iot](s5-iot.json) | 10 | 9 | IoT: many to one |  |
| [m1-rag](m1-rag.json) | 12 | 11 | RAG: two flows that meet in one database, long labels | `long-label` |
| [m2-online-store](m2-online-store.json) | 15 | 18 | Two connections between the same pair, both ways and in one way | `parallel` |
| [m3-saas-tenants](m3-saas-tenants.json) | 13 | 12 | Groups 3 levels deep and connections that end on a group | `nested-3`, `group-connection` |
| [m4-payments](m4-payments.json) | 12 | 18 | Many connections between the same pairs, each with its own label | `loop`, `parallel`, `long-label` |
| [m5-observability](m5-observability.json) | 18 | 19 | One component with 15 connections, 12 of them arriving | `fan-15` |
| [m6-video-platform](m6-video-platform.json) | 15 | 20 | Two long flows in opposite directions through the same groups | `loop` |
| [m7-clinic-arabic](m7-clinic-arabic.json) | 11 | 13 | Arabic names and labels, mixed with Latin text | `arabic`, `loop`, `parallel`, `long-label` |
| [m8-team-chat](m8-team-chat.json) | 14 | 19 | A component connected to itself, and two-way connections | `self`, `loop` |
| [m9-kubernetes](m9-kubernetes.json) | 19 | 19 | Groups 3 levels deep, groups connected to groups, and one group with its own direction | `nested-3`, `group-connection` |
| [m10-machine-learning](m10-machine-learning.json) | 23 | 27 | The largest medium one: live and nightly flows through the same groups, and a very long name | `loop`, `nested-3`, `long-label` |
| [l1-multi-agent](l1-multi-agent.json) | 26 | 35 | Multi-agent system: 5 groups and long-distance connections | `group-connection`, `loop`, `parallel`, `long-label`, `self` |
| [l2-multi-region](l2-multi-region.json) | 34 | 45 | Multi-region cloud: two almost identical sides, groups 3 levels deep | `nested-3`, `group-connection`, `parallel`, `long-label` |
| [l3-microservices-bus](l3-microservices-bus.json) | 38 | 60 | Microservices around an event bus: 60 connections, one component with more than 15 | `fan-15`, `loop`, `parallel`, `long-label` |
| [l4-data-pipeline](l4-data-pipeline.json) | 36 | 45 | Data pipeline: a long chain, very wide | `loop`, `long-label`, `parallel`, `group-connection` |
| [l5-dense](l5-dense.json) | 40 | 60 | The worst case: 40 components, 60 connections, all the difficulties at once | `nested-3`, `group-connection`, `loop`, `parallel`, `self`, `fan-15`, `long-label`, `arabic` |
<!-- /table -->

`s` is small (5 to 10 components), `m` is medium (11 to 25), `l` is large (26 to 40, with at most 60 connections).

## Difficulties

A test finds them in the diagrams and compares them with the index, so each list is complete.

| Name | The diagram has |
| --- | --- |
| `nested-3` | a group in a group in a group |
| `group-connection` | a connection that ends on a group |
| `loop` | arrows that come back to their start through 3 items or more; a two-way arrow counts both ways |
| `parallel` | two connections between the same two items |
| `self` | a component connected to itself |
| `fan-15` | a component with 15 connections or more |
| `long-label` | a label of 40 characters or more, out of 60 |
| `arabic` | a label in Arabic |

## Measuring the layout

`pnpm bench` lays out the 20 files in both directions, with the fonts of the app, and prints the defects, the crossings and the time of
each. It fails when there is a defect. `pnpm vitest run benchmarks` checks the same, and more. [`layout.ts`](layout.ts) runs the engine in
Node for both.

## Small changes

[`changes/`](changes/) holds 30 changes of these diagrams: add, connect, group, remove and rename, with the names of the items in place of
their ids. `pnpm bench --changes` lays out each one from the picture before it, and prints how many of the components moved more than 8 px.
It fails with a defect, or when fewer than 80 % of the changes move fewer than 20 % of the components.

## Pins

`pnpm bench --pins` moves three components of five diagrams by 80 px or more and pins them ([`pins.ts`](pins.ts)), then lays each one out
from the picture before it, and from nothing as Tidy up does. It fails with a defect.

## Directions

[`directions.ts`](directions.ts) turns some groups, or all of them, in five diagrams. `pnpm vitest run benchmarks` lays them out in both
directions: no defect, and the arrows inside a group go its way.

## Pictures

[`pictures/`](pictures/) holds, for each file, the places the layout gave (`.geometry.json`) and the drawing of `src/scene/` on them, one SVG
for each theme. `reference` is "Example diagram/Plain" of the design. The places are saved, so a picture only changes when the drawing does.
Icons show a letter: these pictures do not read the kit. On the canvas, the icons come with E2.9 (#87).

- `pnpm vitest run src/scene` compares the drawing with the pictures.
- After a wanted change of the drawing, `pnpm vitest run src/scene -u` writes them again. Look at them in a browser before keeping them.
- After a wanted change of the layout, run `node benchmarks/pictures/save-geometry.mjs` first.

## Changing one

1. Edit its text in [`build/`](build/). Never edit the JSON, the index or the table above.
2. Run `node benchmarks/build/build.mjs`.
3. Run `cargo test -p horizon-core --test benchmarks` and `pnpm vitest run benchmarks`.
4. Save its [picture](#pictures) again.

```text
title: Task tracker                                       also: subtitle:, direction: TB
about: Web, API and database: the simplest case           the table above
covers: loop, parallel                                    the index

group server "Server" icon=docker color=blue              also: border=dashed direction=TB
  api "REST API" subtitle="Tasks" icon=go                 inside the group: two more spaces. Also: form=icon note="..."
db "PostgreSQL" icon=postgresql

api > db: SQL                                             > request, ~> async, <> two-way, - relation
```

An id is a UUIDv5 made from `file/key`, for example `s1-web-api-db/api`. So a new line changes nothing else in the JSON, and renaming a
key is the same as making a new item. Connections that repeat the same pair are numbered in their order: add a new one after the others.

The icons are the names we expect in the kit. The kit has only its first 55 icons (K1.1), so a name may have to follow it when the
others come (K3.2).

If a diagram proves impossible to draw well, even by hand, replace it and write here why.
