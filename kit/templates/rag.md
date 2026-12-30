## Overview

An assistant that answers questions from your own documents, and says where the answer is from.

TODO: who uses it, and how many people.

## Goals and non-goals

- Each answer shows its sources.
- A new document can be used after a few minutes.
- Not a goal: TODO

## Components

| Name | What it is | Group |
| --- | --- | --- |
| Chat app | React | App |
| API | FastAPI | App |
| Documents | PDF and web pages | Ingestion |
| Splitter | Cuts texts in parts | Ingestion |
| Embeddings | Texts to numbers | Knowledge |
| Vector store | Finds similar texts | Knowledge |
| Language model | Writes the answer | Answer |

## Main flows

1. Documents are cut in parts by the splitter.
2. Embeddings turn each part into numbers, kept in the vector store.
3. A question is turned into numbers in the same way.
4. The vector store finds similar texts.
5. The language model writes the answer from the question and these texts.

TODO: what happens when a step fails.

## Data

The vector store holds the parts and their source. It can be made again from the documents.

TODO: how long it is kept, and how it is backed up.

## Security

A person gets answers only from the documents they can read. Texts sent to the model are not kept by it.

TODO: where the secrets are kept.

## Decisions

- Search and then answer, not a trained model: a document is changed without training.
- TODO
