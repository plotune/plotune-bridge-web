// Starts Bridge Web inside a chat client's MCP Apps view (ChatGPT, Claude; plan packages/workspace-ui/docs/plans/chat-view.md).
// The gateway's fixed view HTML sets `globalThis.__PLOTUNE_CHAT__ = 1` and loads this file from https://bridge.plotune.net/.
// It is not hashed, so the view HTML never changes while the site does. The page itself runs on the client's sandbox origin:
// - relative URLs (the extension catalog, key-sandbox.html) resolve against the site through a <base>;
// - a worker from another origin cannot start, so each becomes a classic blob worker that loads the real script with
//   importScripts, with `self.location` set to the real URL (the built workers resolve their files, such as the Lua wasm, from it);
// - index.html is read fresh and its entry script and styles are started here.
(() => {
  const script = document.currentScript;
  const base = new URL('./', script instanceof HTMLScriptElement && script.src ? script.src : 'https://bridge.plotune.net/').href;

  const baseElement = document.createElement('base');
  baseElement.href = base;
  document.head.prepend(baseElement);

  const NativeWorker = window.Worker;
  if (NativeWorker) {
    const ChatWorker = function Worker(url, options) {
      const absolute = new URL(String(url), base).href;
      if (new URL(absolute).origin === location.origin) return new NativeWorker(url, options);
      // Bridge Web's built workers are self-contained classic scripts. ChatGPT refuses a blob module worker that imports another
      // origin, while importScripts works in both clients (trial, 2026-12-19).
      const source = `Object.defineProperty(self,'location',{value:new URL(${JSON.stringify(absolute)}),configurable:true});importScripts(${JSON.stringify(absolute)});`;
      const blob = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }));
      return new NativeWorker(blob, options && options.name ? { name: options.name } : undefined);
    };
    ChatWorker.prototype = NativeWorker.prototype;
    window.Worker = ChatWorker;
  }

  const start = (html) => {
    const page = new DOMParser().parseFromString(html, 'text/html');
    for (const link of page.querySelectorAll('link[rel="stylesheet"][href], link[rel="modulepreload"][href]')) {
      const copy = document.createElement('link');
      copy.rel = link.rel;
      copy.crossOrigin = '';
      copy.href = new URL(link.getAttribute('href'), base).href;
      document.head.append(copy);
    }
    if (!document.getElementById('root')) {
      const root = document.createElement('div');
      root.id = 'root';
      document.body.append(root);
    }
    const entry = page.querySelector('script[type="module"][src]');
    if (!entry) throw new Error('no entry script');
    const main = document.createElement('script');
    main.type = 'module';
    main.crossOrigin = '';
    main.src = new URL(entry.getAttribute('src'), base).href;
    document.head.append(main);
  };

  fetch(new URL('index.html', base).href, { cache: 'no-store', credentials: 'omit' })
    .then((response) => {
      if (!response.ok) throw new Error(`index.html ${response.status}`);
      return response.text();
    })
    .then(start)
    .catch((error) => {
      console.error('Plotune could not start', error);
      document.body.textContent = 'Plotune could not start. Reload the view.';
    });
})();
