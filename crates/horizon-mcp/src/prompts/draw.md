Draw the architecture of this project in Horizon.

1. Read first: the README, the manifests, the configuration of the containers and of the deployment, then the entry points. If there is no code, use what the person described. Ask one question only when two readings would give two different systems.
2. List what runs or holds data, and what talks to what: applications, services, databases, queues, external services. Leave out libraries, folders and classes. Put in only what you read or were told. Find the real technology of each part: its language or framework, its database, its broker, its provider. When the request is vague, draw the usual parts of such a system with the technologies most used for them, and say which ones you assumed.
3. Call `open_project` with the name of the system and `"create": true`. If the project already has a diagram, stop here and follow the update instead.
4. Call `search_kit` once, with every technology and a general word for each one that can be missing. Use the logo of the technology whenever there is one: a service written in Go has the icon of Go. A general icon is only for what has no technology, such as a person.
5. Call `edit_diagram` once with everything: the components and the connections. A name is what the team says ("Orders API"), a subtitle is the technology ("Go"), and a label says what passes ("SQL", "events"). Every component talks to something.
6. Call `check_diagram`, then `render_diagram`. Compare the picture with your list: nothing missing, nothing invented, the right icons. Correct it in one more batch. Two rounds are enough.
7. Call `get_document`, then `update_document`: what the system does, its main flows, and what the diagram cannot show. Keep the text that is already there.
8. Tell the person in a few lines what you drew and what you assumed.
