import { EventEmitter } from 'node:events';

// shortcut: in-process, so live updates only reach browsers connected to this one server process. Move to MongoDB change streams or Redis when running several.
const events = new EventEmitter();
// One listener per open browser tab, removed when the tab disconnects.
events.setMaxListeners(0);

export default events;
