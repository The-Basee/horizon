## Overview

Data from the app and the web is collected, cleaned and shown to the team.

TODO: who uses it, and how many people.

## Goals and non-goals

- The dashboards show the numbers of today.
- The raw data is kept, so that every table can be made again.
- Not a goal: TODO

## Components

| Name | What it is | Group |
| --- | --- | --- |
| App database | PostgreSQL | Sources |
| Web events | Clicks and visits | Sources |
| Ingestion | Kafka | Processing |
| Transform | Spark | Processing |
| Data lake | Raw files | Storage |
| Warehouse | Clean tables | Storage |
| Dashboards | For the team | Use |

## Main flows

1. Changes of the database and web events go to Kafka.
2. The raw data is copied to the data lake.
3. Spark cleans it and writes the tables of the warehouse.
4. The dashboards read the warehouse with SQL.

TODO: what happens when a step fails.

## Data

The data lake keeps the raw files. The warehouse holds clean tables that can be made again.

TODO: how long it is kept, and how it is backed up.

## Security

Names and emails are removed before the warehouse. The dashboards can only read.

TODO: where the secrets are kept.

## Decisions

- The raw data is kept first and changed after: an error in a rule can be repaired.
- TODO
