import { parentPort } from 'worker_threads';

import { createOnDemandQueue } from '#/engine/OnDemandQueue.js';
import FileStream from '#/io/FileStream.js';

if (!parentPort) throw new Error('This file must be run as a worker thread.');
const port = parentPort;
let cache = new FileStream('data/pack', false, true);
const queue = createOnDemandQueue(
    (archive, file) => cache.read(archive, file),
    msg => port.postMessage(msg, msg.type === 'chunk' && msg.data.buffer instanceof ArrayBuffer ? [msg.data.buffer] : []),
    () => {
        cache.close();
        cache = new FileStream('data/pack', false, true);
    },
    8
);
port.on('message', queue.postMessage);
