# Keep the diagram beside your code

In a project, choose **Link to a folder** and take the folder of your repository. Horizon keeps these files up to date in it:

| File | What |
| --- | --- |
| `arch.md` | The document |
| `horizon/diagram.svg` | The picture, which `arch.md` shows on GitHub |
| `horizon/diagram.json` | The diagram as text: a change can be read in a pull request |

Commit them with your code. A teammate who has the repository chooses **Open folder** and gets the same project, with its icons.

**The file changes outside**, after a `git pull` or in another editor: the app shows the new version at once.

**Both sides changed.** Nothing is lost. For the diagram, the version of the folder is taken and yours is kept with the backups: **Keep mine** brings
it back. For the document, Horizon shows the difference and asks.

**The folder is not there**, on a disk that you unplugged for example: you can go on working. Horizon writes again when it comes back.

Horizon writes no other file in the folder, and never deletes one of yours.
