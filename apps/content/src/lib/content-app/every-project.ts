/**
 * A project whose rows a commenting block on the Projects dashboard reads
 * (`workspace/docs/commenting.md`). X's, Medium's and LinkedIn's lists are
 * each read per project, with the server checking the project is the
 * person's own; the block reads each one's list and puts them together, each
 * row naming its project.
 */
export type ScopeProject = { id: string; name: string }
