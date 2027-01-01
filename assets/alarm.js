// A clock for a page behind another window (assets/in-sight.js later): a browser lets such a page's own timers go once a second, and after five minutes
// once a minute. A worker's are left alone. It is told { id, ms } and says the id back when that time has gone by.
onmessage = ({ data: { id, ms } }) => { setTimeout(() => postMessage(id), ms); };
