/* crosswayapp.com's hero: a live simulation of Crossway, not a recording.

   The page's other demo (demo.js) illustrates the product by moving a
   selection ring around hand-drawn figures. This one runs it: a pure
   reducer holds the switcher's real state, a scheduler owns the two
   timers, and a renderer writes DOM from whatever state the visitor
   caused. Nothing here is a scripted sequence, and — as everywhere else
   on this site — no requestAnimationFrame loop exists. JS sets state,
   CSS does the motion.

   Fixtures live at the top because they are DATA, not code: the mobile
   build is a smaller set passed to the same reducer, never a second code
   path. Everything is drawn from the stylesheet's tokens, so the whole
   scene re-cuts for night and for the terminal at no cost.

   Apple's app NAMES appear here (nominative use — they are what makes a
   simulated desktop read as a Mac). Their icons do not: every glyph is
   our own, named by shape below and drawn in ink.

   ---------------------------------------------------------------------
   FIDELITY CONTRACT

   This file is a small model standing in for the whole of the app's
   switcher, so it should say plainly what it does and does not claim.
   The risk it guards against is drift: the app moves, this does not, and
   the hero quietly starts lying.

   MODELLED, and tested:
     · the four shortcuts and the four modes (idle, app, window, grid)
     · opening selects the PREVIOUS item, so one press-and-release
       switches to the app you were just in
     · advance wraps both ways and never clamps
     · cmd-tab from window mode advances the APP and DROPS the window
       selection rather than carrying it
     · cmd-backtick refuses silently on an app with no windows
     · the exposé freezes its window list at session start
     · MRU for apps and for windows; a commit moves both, which is why
       repeated taps ping-pong between the two most recent
     · the native ruleset: an app-only switcher, a chrome-less window
       walk through a frozen order, and no exposé at all
     · the preview pane's delayed first drop, and on every advance the
       strip's fold, dropping again with the new app's windows only
       after PREVIEW_DELAY of rest
     · minimized windows: off the desktop and in the Dock, offered by
       the switcher only when the Include minimized option says so, and
       restored by activating them
     · apps quitting (from their menu: every window goes, the app leaves
       every switcher surface) and launching again from the Dock

   NOT MODELLED, deliberately:
     · the show-delay gate. The real app hides all chrome until you have
       held for SHOW_DELAY; here the row appears at once. A click is
       80-120ms, which straddles 100ms, so gating it would show or hide
       chrome unpredictably on identical gestures.
     · live capture. Thumbnails are drawn sketches, not screenshots.
     · everything the switcher does about the real world: multiple
       monitors, hidden (as in ⌘H) apps, Spaces, window lists changing
       underfoot mid-session.
     · pointer arbitration (the app's "last physical action wins" rule).
       This demo has no hover selection to arbitrate with.
     · the optional native-cycling mode, the alphabetical and macOS
       window orderings, notification badges, and live previews.

   If you are changing the app and wondering whether to change this file:
   the answer is yes for anything in the first list, and no for anything
   in the second. An automated check fails the build if the two timing
   constants below drift from the app's own. */
(function (root) {
  "use strict";

  /* ---- timing ----------------------------------------------------------
     Both are the app's own shipped defaults, 0.100 s and 0.400 s, and an
     automated check keeps them in step with it:

     SHOW_DELAY is recorded but deliberately NOT enforced — see the
     fidelity contract above. PREVIEW_DELAY is: the pane folds the moment
     you advance and drops again only once the selection has rested. */
  var SHOW_DELAY = 100;
  var PREVIEW_DELAY = 400;

  /* ---- window content sketches ----------------------------------------
     A window is legible at hero size only by its silhouette, so each one
     carries a sketch name rather than real content. This matters more
     than it looks: with Crossway off, ⌘` produces NO chrome at all — just
     a raise — so if two windows look alike that state reads as a dead
     button rather than as native macOS. Distinctness is load-bearing. */
  var SKETCH = {
    PAGE: "page",         /* a browser: toolbar with the address pill, then a page */
    CODE: "code",         /* a terminal: light on dark, prompt lines, a cursor      */
    MAIL: "mail",         /* a mailer: mailboxes, the message list, the message     */
    NOTE: "note",         /* a note: a title, then text on ruled paper              */
    MUSIC: "music",       /* a player: album art, then what is playing              */
    MOVIE: "movie",       /* a film: the projector's screen, playing                */
    VIDEO: "video",       /* a browser playing a film: the toolbar, then the screen */
    FILES: "files",       /* a Finder window: a sidebar, then a grid of files       */
  };

  /* ---- apps ------------------------------------------------------------
     Ordered MOST RECENTLY USED first. apps[0] is the app the visitor is
     "in" — the reducer's forward initial selection is index 1, the
     PREVIOUS app, exactly as the real switcher's is.

     `glyph` names a shape we draw ourselves. No Apple icon art. */
  var APPS = [
    { id: "safari",   name: "Safari",   glyph: "compass" },
    { id: "terminal", name: "Terminal", glyph: "prompt" },
    { id: "finder",   name: "Finder",   glyph: "face" },
  ];
  /* THREE apps RUNNING and SEVEN windows: a deliberately small set, so
     a visitor arriving in the middle of a scene has little to read.
     What the set has to keep: a strip worth walking (Terminal, three
     windows), a second app whose windows are worth cycling (Finder,
     two), a tall window and a wide one, a minimized window in two
     different apps (so Include Minimized Windows and the Dock's restore
     mean something), more windows than one exposé row holds, and the
     FILM, which is the live previews shown: it plays in Safari's second
     window, a video page. Safari is in front; Terminal one Tab along.
     The zero-window and one-window cases live in test fixtures rather
     than on the shipped desktop.

     The other four apps are on the desktop, CLOSED: in the Dock
     without a dot, one click from running. They are what the visitor
     launches, quits and switches to when three apps stop being enough,
     and Mail keeps its Dock badge while closed, as the App Store keeps
     its update count. The running three carry none: none of them badges
     on a Mac, and the badge tests bring their own. */
  var CLOSED = [
    { id: "mail",      name: "Mail",             glyph: "envelope", badge: 3 },
    { id: "notes",     name: "Notes",            glyph: "note" },
    { id: "music",     name: "Music",            glyph: "beam" },
    { id: "quicktime", name: "QuickTime Player", glyph: "reel" },
  ];

  /* ---- windows ---------------------------------------------------------
     Also MRU-ordered, and FLAT: every surface reads this one list. The
     exposé grid is a frozen slice of it, not a per-app tree.

     Geometry is percent-of-screen so the desktop scales with the display.
     The windows are spread across the whole desktop at the sizes real
     windows have, the front one sits off-centre, and every window keeps
     a visible edge or corner in the default stack: nothing is buried,
     so every raise is readable and every window can be clicked. The
     test rasterises the stack to check. The reducer must also survive
     an app with ZERO windows — ⌘` aborts silently — which is not
     representable on a believable desktop, so it is covered by a
     fixture in the tests rather than shipped in the hero. */
  var WINDOWS = [
    { id: "sa1", app: "safari",   title: "Crossway, a window switcher for macOS",  sketch: SKETCH.PAGE,  x: 6,  y: 12, w: 42, h: 56 },
    /* A big Terminal window sits over the film: about a fifth of the
       film shows (its bottom band, where the skyline plays), so choosing
       it in the switcher visibly brings it forward. */
    { id: "tm1", app: "terminal", title: "~/Documents — zsh",                      sketch: SKETCH.CODE,  x: 34, y: 28, w: 46, h: 46 },
    { id: "fd1", app: "finder",   title: "Crossway",                               sketch: SKETCH.FILES, x: 46, y: 4,  w: 52, h: 26 },
    { id: "sa2", app: "safari",   title: "Crossway in two minutes",                sketch: SKETCH.VIDEO, x: 37, y: 33, w: 46, h: 48 },
    { id: "tm2", app: "terminal", title: "~/Downloads — zsh",                      sketch: SKETCH.CODE,  x: 2,  y: 60, w: 26, h: 30 },
    { id: "tm3", app: "terminal", title: "~ — top",                                sketch: SKETCH.CODE,  x: 30, y: 20, w: 46, h: 46, minimized: true },
    { id: "sa3", app: "safari",   title: "Apple Developer Documentation",          sketch: SKETCH.PAGE,  x: 10, y: 16, w: 44, h: 50, minimized: true },
    /* Finder's second window. Least recent, so every index above it is
       unchanged, and placed in the clear strip along the bottom right
       where it overlaps nothing: the stack stays readable and ⌘` on
       Finder has somewhere to go. */
    { id: "fd2", app: "finder",   title: "Downloads",                              sketch: SKETCH.FILES, x: 64, y: 80, w: 32, h: 17 },
  ];

  /* ---- the Dock --------------------------------------------------------
     A fixed order, never the MRU: a Dock that reshuffles is not a Dock.
     Finder first, as a Mac's is. And the window a quit app opens when it
     is launched again, one per app, placed where the spread leaves
     room. */
  var DOCK = ["finder", "safari", "mail", "notes", "music", "quicktime", "terminal"];
  var FRESH = {
    finder:    { title: "Recents",      sketch: SKETCH.FILES, x: 24, y: 10, w: 44, h: 40 },
    safari:    { title: "Start Page",   sketch: SKETCH.PAGE,  x: 20, y: 12, w: 52, h: 56 },
    mail:      { title: "Inbox",        sketch: SKETCH.MAIL,  x: 10, y: 20, w: 48, h: 50 },
    notes:     { title: "New Note",     sketch: SKETCH.NOTE,  x: 60, y: 14, w: 30, h: 56 },
    music:     { title: "Browse",       sketch: SKETCH.MUSIC, x: 40, y: 60, w: 30, h: 26 },
    quicktime: { title: "Flipbook.mov", sketch: SKETCH.MOVIE, x: 40, y: 36, w: 46, h: 48 },
    terminal:  { title: "~ — zsh",      sketch: SKETCH.CODE,  x: 34, y: 28, w: 46, h: 46 },
  };

  /* The default desktop. Cloned on use so a stage can never mutate the
     module's own arrays — two stages on one page stay independent. */
  function defaultFixtures() {
    var cloneApp = function (a) {
      return { id: a.id, name: a.name, glyph: a.glyph, badge: a.badge || 0 };
    };
    var apps = APPS.map(cloneApp);
    return {
      apps: apps,
      windows: WINDOWS.map(function (w) {
        return { id: w.id, app: w.app, title: w.title, sketch: w.sketch,
                 x: w.x, y: w.y, w: w.w, h: w.h, minimized: !!w.minimized };
      }),
      /* Every app the Dock lists: the running ones (the SAME objects, so
         a badge set on one is seen from both) and then the closed. */
      catalogue: apps.concat(CLOSED.map(cloneApp)),
    };
  }

  /* The small screen's desktop: two apps, four windows, same shape. A
     3x3 exposé grid of titled thumbnails inside a drawn screen at ~296px
     is an unreadable smudge, so the phone gets fewer things rather than
     smaller ones. A SWAP of data — never a second renderer. */
  function compactFixtures() {
    var keepApps = { safari: 1, terminal: 1 };
    var full = defaultFixtures();
    var windows = full.windows.filter(function (w) { return keepApps[w.app]; });
    var seen = {};
    /* Two each, so the strip still has something to show and ⌘` still
       means something; the film is Safari's second. */
    var limit = { safari: 2, terminal: 2 };
    windows = windows.filter(function (w) {
      seen[w.app] = (seen[w.app] || 0) + 1;
      return seen[w.app] <= limit[w.app];
    });
    var apps = full.apps.filter(function (a) { return keepApps[a.id]; });
    return {
      apps: apps,
      windows: windows,
      /* The whole Dock, the rest of it closed: fewer WINDOWS is the
         point of the small screen, not fewer things to launch. */
      catalogue: apps.concat(full.catalogue.filter(function (a) { return !keepApps[a.id]; })),
    };
  }

  /* ====================================================================
     THE REDUCER

     Pure and synchronous. It never touches the DOM and owns no timers —
     the scheduler calls it, the renderer reads what it produced. That
     split is what makes the hero a simulation rather than a recording:
     every state it can be in is one the visitor drove it to.

     Four modes, matching the app exactly:
       idle    nothing open
       app     the ⌘Tab app row
       window  the ⌘` window strip, within one app
       grid    the ⌥ exposé, a FLAT index into a frozen window list
     ==================================================================== */

  var MODE = { IDLE: "idle", APP: "app", WINDOW: "window", GRID: "grid" };
  var PANE_PHASE = {
    CLOSED: "closed",
    WAITING: "waiting",
    CURRENT: "current",
  };

  /* Which modifier owns a shortcut. The real app keeps ⌘ and ⌥ sessions
     mutually exclusive; here a shortcut belonging to the other
     modifier ends the open session and starts its own, which is the only
     reading that makes sense when the input is buttons. */
  var OWNER = { "cmd-tab": "cmd", "cmd-tick": "cmd", "opt-tab": "opt", "opt-tick": "opt" };

  /* Advance wraps in both directions and never clamps. One helper for
     apps, windows, and the grid — the real app uses one too. */
  function nextIndex(current, count, reverse) {
    if (count <= 0) { return 0; }
    return reverse ? (current - 1 + count) % count : (current + 1) % count;
  }

  /* Opening a session selects the PREVIOUS item, not the current one:
     index 1 forward, the last item in reverse. This is why a single
     ⌘Tab press-and-release switches to the app you were just in. */
  function initialIndex(count, reverse) {
    if (count <= 0) { return 0; }
    return reverse ? count - 1 : Math.min(1, count - 1);
  }

  /* Which windows a SWITCHER may offer. Minimized windows are not in the
     system's own lists at all — that is precisely the gap Crossway fills
     — so without Crossway they are always dropped, and with it the
     includeMinimized option decides. The desktop is unaffected: it draws
     what exists, and a minimized window is simply not on it. */
  function switchable(state, list) {
    if (state.crosswayEnabled && state.includeMinimized) { return list; }
    return list.filter(function (w) { return !w.minimized; });
  }

  function windowsForApp(state, appId) {
    return switchable(state, state.windows.filter(function (w) {
      return w.app === appId;
    }));
  }

  function moveToFront(list, predicate) {
    var i = list.findIndex(predicate);
    if (i <= 0) { return list.slice(); }
    var copy = list.slice();
    var item = copy.splice(i, 1)[0];
    copy.unshift(item);
    return copy;
  }

  function createState(fixtures) {
    return {
      mode: MODE.IDLE,
      appIndex: 0,
      windowIndex: 0,
      gridIndex: 0,
      /* On by default: reaching a minimized window without touching the
         mouse is one of the things Crossway is FOR. */
      includeMinimized: true,
      gridWindows: [],
      /* "all" or "app" while a grid is open: the live region says which. */
      gridScope: null,
      apps: fixtures.apps,
      windows: fixtures.windows,
      /* Every app the desktop has, running or not: the Dock lists these,
         and a quit app is launched again from here. A fixture without
         one has every app running. */
      catalogue: (fixtures.catalogue || fixtures.apps).slice(),
      /* Fresh windows need ids no window has had. */
      spawned: 0,
      crosswayEnabled: true,
      /* Native cmd-backtick walks a FROZEN window order rather than the
         live MRU, which is what makes it a walk and not a ping-pong. */
      nativeCycle: null,
    };
  }

  /* --- session openers -------------------------------------------------- */

  function openApp(state, reverse) {
    if (!state.apps.length) { return state; }
    var s = Object.assign({}, state);
    s.mode = MODE.APP;
    s.appIndex = initialIndex(s.apps.length, reverse);
    s.windowIndex = 0;
    return s;
  }

  /* ⌘` from idle opens on the FRONTMOST app — apps[0], the one you are
     already in — because its job is switching between that app's own
     windows. Aborts to idle if it has none. */
  function openWindow(state, reverse) {
    if (!state.apps.length) { return state; }
    var s = Object.assign({}, state);
    var wins = windowsForApp(state, state.apps[0].id);
    if (!wins.length) { return state; }
    s.mode = MODE.WINDOW;
    s.appIndex = 0;
    s.windowIndex = initialIndex(wins.length, reverse);
    return s;
  }

  /* The grid freezes its window list at session start: later advances
     index into that snapshot, never into the live MRU order, so the
     tiles cannot reshuffle under the visitor mid-session. */
  function openGrid(state, scope, reverse) {
    if (scope === "app" && !state.apps.length) { return state; }
    var s = Object.assign({}, state);
    var list = scope === "app"
      ? windowsForApp(state, state.apps[0].id)
      : switchable(state, state.windows);
    if (!list.length) { return state; }
    s.mode = MODE.GRID;
    s.gridWindows = list;
    s.gridScope = scope;
    s.gridIndex = initialIndex(list.length, reverse);
    return s;
  }

  /* ====================================================================
     THE NATIVE macOS RULESET

     What the visitor gets with Crossway switched off. Deliberately a
     separate branch rather than conditionals threaded through the
     Crossway path: the two behave differently enough that interleaving
     them would hide the very difference the hero exists to show.

     Two things carry the comparison:

     - cmd-backtick draws NOTHING. No panel, no thumbnails, no titles —
       macOS just raises the next window. The demo's desktop has to be
       legible enough that a bare raise reads as an event, which is why
       the fixtures insist on distinct titles and staggered origins.

     - cmd-backtick WALKS, one window at a time, through an order frozen
       when the run began. Crossway's ping-pongs between the two most
       recent instead. Both are right; they are simply different tools,
       and putting them side by side is the argument.

     Exposé does not exist here at all. The option shortcuts are inert, and
     their buttons grey out rather than disappearing. */
  function pressNative(state, shortcut, opts) {
    var reverse = !!(opts && opts.shift);

    /* No exposé without Crossway. */
    if (shortcut === "opt-tab" || shortcut === "opt-tick") { return state; }

    if (shortcut === "cmd-tab") {
      if (!state.apps.length) { return state; }
      var s = Object.assign({}, state);
      s.nativeCycle = null;           /* a different shortcut ends the run */
      if (state.mode === MODE.APP) {
        s.appIndex = nextIndex(state.appIndex, state.apps.length, reverse);
        return s;
      }
      s.mode = MODE.APP;              /* app-only switcher; no strip ever */
      s.appIndex = initialIndex(state.apps.length, reverse);
      return s;
    }

    if (shortcut === "cmd-tick") {
      if (!state.apps.length) { return state; }
      var appId = state.apps[0].id;
      var cycle = state.nativeCycle;
      if (!cycle || cycle.app !== appId) {
        var order = windowsForApp(state, appId);
        /* One window means there is nothing to cycle to, and macOS shows
           nothing at all. Not an error — just no visible effect. */
        if (order.length < 2) { return state; }
        cycle = { app: appId, order: order.map(function (w) { return w.id; }), index: 0 };
      }
      var i = nextIndex(cycle.index, cycle.order.length, reverse);
      var targetId = cycle.order[i];
      var n = Object.assign({}, state);
      n.nativeCycle = { app: appId, order: cycle.order, index: i };
      n.windows = moveToFront(state.windows, function (w) { return w.id === targetId; });
      n.mode = MODE.IDLE;             /* the raise IS the whole event */
      return n;
    }

    return state;
  }

  /* --- the shortcut table --------------------------------------------------- */

  function press(state, shortcut, opts) {
    var reverse = !!(opts && opts.shift);
    if (!OWNER[shortcut]) { return state; }
    if (!state.crosswayEnabled) { return pressNative(state, shortcut, opts); }

    /* A shortcut from the other modifier ends this session first. */
    if (state.mode !== MODE.IDLE) {
      var openOwner = (state.mode === MODE.GRID) ? "opt" : "cmd";
      if (OWNER[shortcut] !== openOwner) {
        state = commit(state);
      }
    }

    if (shortcut === "cmd-tab") {
      if (state.mode === MODE.APP) {
        var a = Object.assign({}, state);
        a.appIndex = nextIndex(state.appIndex, state.apps.length, reverse);
        return a;
      }
      /* From WINDOW mode ⌘Tab advances the APP and DROPS the window
         selection entirely — it does not carry the highlighted window
         across. Subtle, and the thing a naive port gets wrong. */
      if (state.mode === MODE.WINDOW) {
        var b = Object.assign({}, state);
        b.mode = MODE.APP;
        b.appIndex = nextIndex(state.appIndex, state.apps.length, reverse);
        b.windowIndex = 0;
        return b;
      }
      return openApp(state, reverse);
    }

    if (shortcut === "cmd-tick") {
      /* Descend from the app row into that app's windows. Silently
         refuses if the highlighted app has none — the session simply
         stays where it was rather than opening an empty strip. */
      if (state.mode === MODE.APP) {
        var wins = windowsForApp(state, state.apps[state.appIndex].id);
        if (!wins.length) { return state; }
        var c = Object.assign({}, state);
        c.mode = MODE.WINDOW;
        c.windowIndex = initialIndex(wins.length, reverse);
        return c;
      }
      if (state.mode === MODE.WINDOW) {
        var d = Object.assign({}, state);
        var n = windowsForApp(state, state.apps[state.appIndex].id).length;
        d.windowIndex = nextIndex(state.windowIndex, n, reverse);
        return d;
      }
      return openWindow(state, reverse);
    }

    if (shortcut === "opt-tab" || shortcut === "opt-tick") {
      var scope = shortcut === "opt-tick" ? "app" : "all";
      /* The OTHER grid's shortcut inside an open grid switches to that grid
         (⌥` in the all-windows grid shows the front app's windows, ⌥Tab
         in the app's grid shows every window), and the same shortcut walks
         the grid that is open. The app walks the open grid on either
         shortcut; the demo parts from it on purpose so a visitor clicking
         "All windows" then "App windows" sees the two features, not the
         same grid stepping on. */
      if (state.mode === MODE.GRID && state.gridScope === scope) {
        var e = Object.assign({}, state);
        e.gridIndex = nextIndex(state.gridIndex, state.gridWindows.length, reverse);
        return e;
      }
      if (state.mode === MODE.GRID) {
        var other = openGrid(state, scope, reverse);
        return other.mode === MODE.GRID && other.gridScope === scope ? other : state;
      }
      return openGrid(state, scope, reverse);
    }

    return state;
  }

  /* Tab within an open session. Same advance in every mode. */
  function advance(state, opts) {
    var reverse = !!(opts && opts.shift);
    /* Native has only the app switcher to advance through. */
    if (!state.crosswayEnabled && state.mode !== MODE.APP) { return state; }
    if (state.mode === MODE.APP) {
      var a = Object.assign({}, state);
      a.appIndex = nextIndex(state.appIndex, state.apps.length, reverse);
      return a;
    }
    if (state.mode === MODE.WINDOW) {
      var b = Object.assign({}, state);
      var n = windowsForApp(state, state.apps[state.appIndex].id).length;
      b.windowIndex = nextIndex(state.windowIndex, n, reverse);
      return b;
    }
    if (state.mode === MODE.GRID) {
      var c = Object.assign({}, state);
      c.gridIndex = nextIndex(state.gridIndex, state.gridWindows.length, reverse);
      return c;
    }
    return state;
  }

  /* Esc abandons the session. Nothing is committed, so no MRU moves and
     the desktop is exactly as it was. */
  function escape(state) {
    var s = Object.assign({}, state);
    s.mode = MODE.IDLE;
    s.gridWindows = [];
    s.gridScope = null;
    s.nativeCycle = null;
    return s;
  }

  /* The mouse picks a cell directly rather than walking to it. Each pick
     is gated on the surface it belongs to, so a stray event on a surface
     that is not open changes nothing: an app is picked from the row (or
     from the strip, which climbs back to the row), a window from the
     strip of the selected app, a tile from the exposé. */
  function selectApp(state, index) {
    if (state.mode !== MODE.APP && state.mode !== MODE.WINDOW) { return state; }
    if (index < 0 || index >= state.apps.length) { return state; }
    return Object.assign({}, state, { mode: MODE.APP, appIndex: index, windowIndex: 0 });
  }
  function selectWindow(state, index) {
    if (state.mode !== MODE.APP && state.mode !== MODE.WINDOW) { return state; }
    /* Without Crossway there is no strip to pick from. */
    if (!state.crosswayEnabled || !state.apps.length) { return state; }
    var n = windowsForApp(state, state.apps[state.appIndex].id).length;
    if (index < 0 || index >= n) { return state; }
    return Object.assign({}, state, { mode: MODE.WINDOW, windowIndex: index });
  }
  function selectGrid(state, index) {
    if (state.mode !== MODE.GRID) { return state; }
    if (index < 0 || index >= state.gridWindows.length) { return state; }
    return Object.assign({}, state, { gridIndex: index });
  }

  /* What the selection resolves to, or null when nothing is open. */
  function selectedWindow(state) {
    if (state.mode === MODE.WINDOW) {
      return windowsForApp(state, state.apps[state.appIndex].id)[state.windowIndex] || null;
    }
    if (state.mode === MODE.GRID) {
      return state.gridWindows[state.gridIndex] || null;
    }
    if (state.mode === MODE.APP) {
      return windowsForApp(state, state.apps[state.appIndex].id)[0] || null;
    }
    return null;
  }

  function selectedApp(state) {
    if (state.mode === MODE.GRID) {
      var w = selectedWindow(state);
      return w ? state.apps.find(function (a) { return a.id === w.app; }) || null : null;
    }
    if (state.mode === MODE.IDLE) { return null; }
    return state.apps[state.appIndex] || null;
  }

  /* Releasing the modifier commits. Both MRU lists move — the chosen
     window to the front of the flat list, its app to the front of the
     app list — which is what makes repeated taps ping-pong between the
     two most recent. That is correct, and it is the point. */
  /* ====================================================================
     THE DESKTOP IS REAL TOO

     Windows raise, move, close, minimize and zoom. All of it goes
     through the reducer, so the switcher's lists and the desktop can
     never disagree about what exists or what is minimized — which is
     the whole reason the minimized option has anything to talk about.
     ==================================================================== */

  function mapWindow(state, id, fn) {
    return Object.assign({}, state, {
      windows: state.windows.map(function (w) {
        return w.id === id ? fn(w) : w;
      }),
    });
  }

  /* Clicking a window activates its app as well as raising the window:
     the app moves to the front of the MRU, so the menu bar, ⌘` and the
     app-scoped grid all agree about which app is current. Without this
     the menu bar names one app while ⌘` cycles another's windows. */
  function raiseWindow(state, id) {
    var win = state.windows.find(function (w) { return w.id === id; });
    if (!win) { return state; }
    return Object.assign({}, state, {
      windows: moveToFront(state.windows, function (w) { return w.id === id; }),
      apps: moveToFront(state.apps, function (a) { return a.id === win.app; }),
    });
  }

  function closeWindow(state, id) {
    return Object.assign({}, state, {
      windows: state.windows.filter(function (w) { return w.id !== id; }),
      /* A closed window cannot stay in an open exposé. */
      gridWindows: state.gridWindows.filter(function (w) { return w.id !== id; }),
    });
  }

  function minimizeWindow(state, id) {
    return mapWindow(state, id, function (w) {
      return Object.assign({}, w, { minimized: true });
    });
  }

  /* Zoom TOGGLES, and remembers where the window was. macOS zoom is not
     really "maximize", but in a demo of a switcher the distinction earns
     nothing and full-screen reads instantly. */
  function zoomWindow(state, id) {
    return mapWindow(state, id, function (w) {
      if (w.zoomed) {
        var r = w.restore || { x: w.x, y: w.y, w: w.w, h: w.h };
        return Object.assign({}, w, {
          zoomed: false, restore: null, x: r.x, y: r.y, w: r.w, h: r.h,
        });
      }
      return Object.assign({}, w, {
        zoomed: true,
        restore: { x: w.x, y: w.y, w: w.w, h: w.h },
        x: 0, y: 0, w: 100, h: 100,
      });
    });
  }

  /* Percentages of the desktop, clamped so a window can always be caught
     again: a strip of the title bar stays on screen on every side. */
  function moveWindow(state, id, x, y) {
    return mapWindow(state, id, function (w) {
      if (w.zoomed) { return w; }
      var minX = -(w.w - 8);
      var maxX = 100 - 8;
      return Object.assign({}, w, {
        x: Math.max(minX, Math.min(maxX, x)),
        y: Math.max(0, Math.min(100 - 6, y)),
      });
    });
  }

  /* The smallest a window can be dragged to, in percent of the desktop:
     a title bar with a little body under it, still a window and still
     catchable. The largest is the screen, which the zoom already knows.
     A pull may bring a floor of its own in the same percent (`from.min`,
     the wiring's floorFor), and the larger of the two holds: on a phone's
     small desktop this share leaves a window no taller than its bar. */
  var MIN_WIN = { w: 18, h: 16 };

  /* Resize by an edge or a corner. `frame` is where the pointer would
     put the window; `from` says which edges are being pulled (l, t), so
     when the minimum or the screen stops a pull it is the pulled edge
     that stops and the other one stays put, as on a Mac. Zoomed windows
     do not resize; the zoom is the size. */
  function resizeWindow(state, id, frame, from) {
    from = from || {};
    var minW = Math.max(MIN_WIN.w, (from.min && from.min.w) || 0);
    var minH = Math.max(MIN_WIN.h, (from.min && from.min.h) || 0);
    return mapWindow(state, id, function (w) {
      if (w.zoomed) { return w; }
      var x = frame.x, y = frame.y;
      var right = frame.x + frame.w, bottom = frame.y + frame.h;
      if (x < 0) { x = 0; }
      if (y < 0) { y = 0; }
      if (right > 100) { right = 100; }
      if (bottom > 100) { bottom = 100; }
      var width = right - x, height = bottom - y;
      if (width < minW) {
        if (from.l) { x = right - minW; }
        width = minW;
      }
      if (height < minH) {
        if (from.t) { y = bottom - minH; }
        height = minH;
      }
      if (x + width > 100) { x = 100 - width; }
      if (y + height > 100) { y = 100 - height; }
      if (x < 0) { x = 0; }
      if (y < 0) { y = 0; }
      return Object.assign({}, w, { x: x, y: y, w: width, h: height });
    });
  }

  /* Quit, from the app's own menu: every window goes, minimized ones
     included, the app leaves the MRU and so every switcher surface, and
     any open session is abandoned rather than committed (the pointer is
     on the menu bar, not on a shortcut). The next app in the MRU becomes
     the active one, as on a Mac. */
  function quitApp(state, id) {
    if (!state.apps.some(function (a) { return a.id === id; })) { return state; }
    var s = escape(state);
    s.apps = s.apps.filter(function (a) { return a.id !== id; });
    s.windows = s.windows.filter(function (w) { return w.app !== id; });
    s.appIndex = 0;
    s.windowIndex = 0;
    s.gridIndex = 0;
    return s;
  }

  /* ---- the Dock's three verbs ----------------------------------------
     Each abandons any open session first, as a quit does: the pointer is
     on the Dock, not on a shortcut. */

  /* Restore a minimized window: back on the desktop, in front, and its
     app active, exactly what clicking it in the Dock does. */
  function restoreWindow(state, id) {
    var win = state.windows.find(function (w) { return w.id === id; });
    if (!win) { return state; }
    var s = escape(state);
    s.windows = moveToFront(s.windows.map(function (w) {
      return w.id === id ? Object.assign({}, w, { minimized: false }) : w;
    }), function (w) { return w.id === id; });
    s.apps = moveToFront(s.apps, function (a) { return a.id === win.app; });
    return s;
  }

  /* Activate a running app: to the front of the MRU, its windows that
     are on the desktop brought forward in their own order, and if every
     one of them is minimized, the most recent one restored, as the Dock
     does. */
  function activateApp(state, id) {
    if (!state.apps.some(function (a) { return a.id === id; })) { return state; }
    var mine = state.windows.filter(function (w) { return w.app === id; });
    var up = mine.filter(function (w) { return !w.minimized; });
    if (!up.length && mine.length) { return restoreWindow(state, mine[0].id); }
    var s = escape(state);
    s.apps = moveToFront(s.apps, function (a) { return a.id === id; });
    s.windows = up.concat(s.windows.filter(function (w) { return w.app !== id || w.minimized; }));
    return s;
  }

  /* Launch a quit app: back at the front of the MRU with one fresh
     window from its template, in front. On a running app this is
     activate, which is what a Dock click means either way. */
  function launchApp(state, id) {
    if (state.apps.some(function (a) { return a.id === id; })) { return activateApp(state, id); }
    var app = state.catalogue.find(function (a) { return a.id === id; });
    var fresh = FRESH[id];
    if (!app || !fresh) { return state; }
    var s = escape(state);
    var n = (state.spawned || 0) + 1;
    s.spawned = n;
    s.apps = [app].concat(s.apps);
    s.windows = [{ id: id + "-" + n, app: id, title: fresh.title, sketch: fresh.sketch,
                   x: fresh.x, y: fresh.y, w: fresh.w, h: fresh.h, minimized: false }].concat(s.windows);
    return s;
  }

  function commit(state) {
    if (state.mode === MODE.IDLE) { return state; }
    var win = selectedWindow(state);
    var app = selectedApp(state);
    var s = Object.assign({}, state);
    if (win) {
      s.windows = moveToFront(state.windows, function (w) { return w.id === win.id; });
      /* Activating a minimized window restores it, exactly as it does on
         a Mac. Without this the demo would commit to a window that then
         stays invisible. */
      if (win.minimized) {
        s.windows = s.windows.map(function (w) {
          return w.id === win.id ? Object.assign({}, w, { minimized: false }) : w;
        });
      }
    }
    if (app) {
      s.apps = moveToFront(s.apps, function (a) { return a.id === app.id; });
    }
    s.mode = MODE.IDLE;
    s.gridWindows = [];
    s.gridScope = null;
    s.nativeCycle = null;
    s.appIndex = 0;
    s.windowIndex = 0;
    s.gridIndex = 0;
    return s;
  }

  /* --- the stage: a thin mutable shell over the pure functions --------- */

  function createStage(fixtures) {
    var state = createState(fixtures || defaultFixtures());
    return {
      get state() { return state; },
      press: function (shortcut, opts) { state = press(state, shortcut, opts); return state; },
      advance: function (opts) { state = advance(state, opts); return state; },
      escape: function () { state = escape(state); return state; },
      release: function () { state = commit(state); return state; },
      selectApp: function (i) { state = selectApp(state, i); return state; },
      selectWindow: function (i) { state = selectWindow(state, i); return state; },
      selectGrid: function (i) { state = selectGrid(state, i); return state; },
      /* Changing what the switcher may reach mid-session would move the
         selection under the visitor, so this abandons the session first —
         the same reasoning as the mode switch below. */
      raiseWindow: function (id) { state = raiseWindow(state, id); return state; },
      closeWindow: function (id) { state = closeWindow(state, id); return state; },
      minimizeWindow: function (id) { state = minimizeWindow(state, id); return state; },
      zoomWindow: function (id) { state = zoomWindow(state, id); return state; },
      moveWindow: function (id, x, y) { state = moveWindow(state, id, x, y); return state; },
      resizeWindow: function (id, frame, from) { state = resizeWindow(state, id, frame, from); return state; },
      quitApp: function (id) { state = quitApp(state, id); return state; },
      launchApp: function (id) { state = launchApp(state, id); return state; },
      activateApp: function (id) { state = activateApp(state, id); return state; },
      restoreWindow: function (id) { state = restoreWindow(state, id); return state; },
      setIncludeMinimized: function (on) {
        state = escape(state);
        state = Object.assign({}, state, { includeMinimized: !!on });
        return state;
      },
      setCrosswayEnabled: function (on) {
        /* Abandon rather than commit: flipping the toggle is the visitor
           inspecting the comparison, not choosing a window, so it must
           not reorder anything behind their back. */
        state = escape(state);
        state = Object.assign({}, state, { crosswayEnabled: !!on });
        return state;
      },
      selectedWindow: function () { return selectedWindow(state); },
      selectedApp: function () { return selectedApp(state); },
      windowsForApp: function (appId) { return windowsForApp(state, appId); },
    };
  }

  /* ====================================================================
     WHAT A SCREEN READER HEARS

     The demo is visual by nature, so without this it is a box that
     announces nothing. One polite live region, one sentence per SETTLED
     state — not a stream. Walking the app row fires an advance every
     keystroke, and reading each one aloud would bury the visitor; the
     sentence is only spoken when it actually changes.

     Pure function, so the wording is testable without a browser.
     ==================================================================== */
  function describeState(state, last) {
    if (state.mode === MODE.IDLE) {
      /* After a commit, say what happened rather than going silent. */
      if (last && last.committedApp) {
        var w = last.committedWindow;
        return w ? "Switched to " + last.committedApp + ", " + w + "."
                 : "Switched to " + last.committedApp + ".";
      }
      return "";
    }

    /* The same lists the panel renders, never the raw window list: with
       Include minimized off, the raw list names a window the strip does
       not show and counts one it cannot reach. */
    var app = state.apps[state.appIndex];

    if (state.mode === MODE.APP) {
      var n = windowsForApp(state, app.id).length;
      if (!state.crosswayEnabled) {
        return "System switcher. " + app.name + " selected.";
      }
      return "Switcher open. " + app.name + " selected, " +
        n + (n === 1 ? " window." : " windows.");
    }

    if (state.mode === MODE.WINDOW) {
      var wins = windowsForApp(state, app.id);
      var win = wins[state.windowIndex];
      return app.name + " windows. " + (win ? win.title : "none") +
        ", " + (state.windowIndex + 1) + " of " + wins.length + ".";
    }

    if (state.mode === MODE.GRID) {
      var g = state.gridWindows[state.gridIndex];
      var scope = state.gridScope === "app" && state.apps.length
        ? state.apps[0].name + " windows. "
        : "All windows. ";
      return scope + (g ? g.title : "none") +
        ", " + (state.gridIndex + 1) + " of " + state.gridWindows.length + ".";
    }
    return "";
  }

  /* ====================================================================
     THE RENDERER

     Idempotent: render(state) can run at any moment and produces the
     same DOM for the same state. It creates each window element once and
     thereafter only updates attributes, so nothing is torn down and
     rebuilt — which is both why it is cheap and why CSS transitions
     survive across renders.

     There is no loop here. The renderer runs when something happened,
     and the motion between two renders belongs entirely to CSS.
     ==================================================================== */

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) { e.className = cls; }
    if (text != null) { e.textContent = text; }
    return e;
  }

  /* DOM writes are paint requests. Keep the renderer's idempotence literal:
     writing the value an element already has is not harmless when that
     element sits inside a filtered compositor layer. */
  function setText(e, value) {
    value = value == null ? "" : String(value);
    if (e.textContent !== value) { e.textContent = value; }
  }
  function setAttr(e, name, value) {
    value = String(value);
    if (e.getAttribute(name) !== value) { e.setAttribute(name, value); }
  }
  function setStyle(e, name, value) {
    if (e.style[name] !== value) { e.style[name] = value; }
  }

  function bars(n, cls) {
    var frag = document.createDocumentFragment();
    for (var i = 0; i < n; i++) { frag.appendChild(el("i", cls || "cw-bar")); }
    return frag;
  }

  /* Windows are told apart by silhouette, not by reading them: one
     drawing per app, and the one thing that makes each is stated where
     it is built. The waveform is a fixed profile: the same window must
     draw the same picture on every render, or an idempotent renderer is
     a lie. All of it is grey; the app glyphs stay the only colour. */
  function buildSketch(kind, projector) {
    var s = el("div", "cw-sketch cw-sketch-" + kind);
    if (kind === SKETCH.MOVIE) {
      /* the film is what makes it a player: a screen the projector
         paints, in the window and in every preview of it alike */
      var screen = projector ? projector.mount() : el("div", "cw-reel");
      s.appendChild(screen);
      /* Miniatures keep this direct handle so the renderer can suspend a
         cached-but-hidden screen without querying or rebuilding its tree. */
      if (projector) { s._cwProjectorHost = screen; }
    } else if (kind === SKETCH.VIDEO) {
      /* a browser's toolbar over the film is what makes it a video
         page: the same projector screen, under a page's chrome, so a
         Safari window playing the film is not a QuickTime window */
      var vbar = el("div", "cw-toolbar");
      vbar.appendChild(el("i", "cw-nav"));
      vbar.appendChild(el("i", "cw-nav"));
      vbar.appendChild(el("i", "cw-url"));
      s.appendChild(vbar);
      var viewport = el("div", "cw-viewport");
      var vscreen = projector ? projector.mount() : el("div", "cw-reel");
      viewport.appendChild(vscreen);
      s.appendChild(viewport);
      if (projector) { s._cwProjectorHost = vscreen; }
    } else if (kind === SKETCH.PAGE) {
      /* the address pill is what makes it a browser */
      var bar = el("div", "cw-toolbar");
      bar.appendChild(el("i", "cw-nav"));
      bar.appendChild(el("i", "cw-nav"));
      bar.appendChild(el("i", "cw-url"));
      s.appendChild(bar);
      s.appendChild(el("div", "cw-head"));
      var cols = el("div", "cw-cols");
      for (var c = 0; c < 2; c++) {
        var col = el("div", "cw-col");
        col.appendChild(bars(c === 0 ? 5 : 4));
        cols.appendChild(col);
      }
      s.appendChild(cols);
    } else if (kind === SKETCH.CODE) {
      /* light on dark is what makes it a terminal */
      for (var l = 0; l < 6; l++) {
        var line = el("div", "cw-line");
        line.appendChild(el("i", "cw-prompt"));
        line.appendChild(el("i", "cw-bar"));
        s.appendChild(line);
      }
      var last = el("div", "cw-line");
      last.appendChild(el("i", "cw-prompt"));
      last.appendChild(el("i", "cw-cursor"));
      s.appendChild(last);
    } else if (kind === SKETCH.MAIL) {
      /* three panes are what make it a mailer */
      var side = el("div", "cw-pane cw-pane-side");
      side.appendChild(bars(4));
      var list = el("div", "cw-pane cw-pane-list");
      for (var r = 0; r < 4; r++) {
        var row = el("div", "cw-row");
        row.appendChild(el("i", "cw-dot"));
        var lines = el("div", "cw-lines");
        lines.appendChild(el("i", "cw-bar is-strong"));
        lines.appendChild(el("i", "cw-bar"));
        row.appendChild(lines);
        list.appendChild(row);
      }
      var read = el("div", "cw-pane cw-pane-read");
      read.appendChild(el("div", "cw-head"));
      read.appendChild(bars(5));
      s.appendChild(side);
      s.appendChild(list);
      s.appendChild(read);
    } else if (kind === SKETCH.FILES) {
      /* a sidebar of places and a grid of files are what make it a Finder window */
      var nav = el("div", "cw-pane cw-pane-nav");
      nav.appendChild(bars(5));
      var files = el("div", "cw-files");
      for (var f = 0; f < 8; f++) {
        var file = el("div", "cw-file");
        file.appendChild(el("i", "cw-file-icon"));
        file.appendChild(el("i", "cw-bar"));
        files.appendChild(file);
      }
      s.appendChild(nav);
      s.appendChild(files);
    } else if (kind === SKETCH.NOTE) {
      /* the ruling is what makes it a note */
      s.appendChild(el("i", "cw-bar is-title"));
      s.appendChild(bars(5));
    } else if (kind === SKETCH.MUSIC) {
      /* the album art is what makes it a player */
      var tiles = el("div", "cw-tiles");
      for (var t = 0; t < 4; t++) { tiles.appendChild(el("i", "cw-tile-art")); }
      s.appendChild(tiles);
      var now = el("div", "cw-now");
      now.appendChild(el("i", "cw-tile-art"));
      var wave = el("div", "cw-wave");
      var heights = [30, 62, 44, 88, 56, 100, 48, 74, 36, 66, 52, 82, 40, 58];
      for (var i = 0; i < heights.length; i++) {
        var beat = el("i");
        beat.style.height = heights[i] + "%";
        wave.appendChild(beat);
      }
      now.appendChild(wave);
      s.appendChild(now);
    } else {
      s.appendChild(bars(6));
    }
    return s;
  }

  function buildWindow(win, projector) {
    var w = el("div", "cw-win");
    w.dataset.win = win.id;
    var bar = el("div", "cw-win-bar");
    var lights = el("div", "cw-lights");
    ["close", "min", "zoom"].forEach(function (k) {
      lights.appendChild(el("i", "cw-light cw-light-" + k));
    });
    bar.appendChild(lights);
    var title = el("span", "cw-win-title", win.title);
    bar.appendChild(title);
    var body = el("div", "cw-win-body cw-body-" + win.sketch);
    body.appendChild(buildSketch(win.sketch, projector));
    w.appendChild(bar);
    w.appendChild(body);
    /* Kept for the desktop's wiring, which asks where the lights' corner
       of the bar ends on every move of the pointer (edgeFor). */
    w._cwBar = bar;
    w._cwTitle = title;
    return w;
  }

  /* Geometry lives in the model and changes as windows are dragged and
     zoomed, so it is written on every render rather than once at build. */
  function placeWindow(e, win) {
    setStyle(e, "left", win.x + "%");
    setStyle(e, "top", win.y + "%");
    setStyle(e, "width", win.w + "%");
    setStyle(e, "height", win.h + "%");
  }

  /* A thumbnail is a picture of a WHOLE WINDOW, chrome included — the
     same construction the desktop draws, shrunk. Crossway captures the
     window, so its title bar and traffic lights are in the shot; a bare
     sketch in a bordered card is a content card, not a screenshot.
     
     It is LETTERBOXED, never stretched, as the app's own tiles are. The
     miniature keeps its own aspect and
     is centred in the slot, and the leftover bars stay transparent so the
     pane — or, on a selected tile, the selection tint — shows through
     them. Which axis binds is decided here rather than left to CSS, so a
     tall window pillarboxes and a wide one letterboxes. */
  function buildMini(win, opts, projector) {
    var m = el("div", "cw-mini");
    var bar = el("div", "cw-win-bar");
    var lights = el("div", "cw-lights");
    ["close", "min", "zoom"].forEach(function (k) {
      lights.appendChild(el("i", "cw-light cw-light-" + k));
    });
    bar.appendChild(lights);
    var title = el("span", "cw-win-title", win.title);
    bar.appendChild(title);
    var body = el("div", "cw-win-body cw-body-" + win.sketch);
    var sketch = buildSketch(win.sketch, projector);
    body.appendChild(sketch);
    m.appendChild(bar);
    m.appendChild(body);
    m._cwTitle = title;
    m._cwAllowsTag = !(opts && opts.tag === false);
    m._cwProjectorHost = sketch._cwProjectorHost || null;

    /* Crossway marks a minimized window on its own tile, because
       reaching one without the mouse is the point of showing it at all.
       Bottom-right, over the picture, as the app has it. */
    if (win.minimized && m._cwAllowsTag) {
      m._cwTag = el("span", "cw-mini-tag", "Minimized");
      m.appendChild(m._cwTag);
    }

    var ratio = (win.w / win.h) * DESKTOP_ASPECT;
    setStyle(m, "aspectRatio", String(ratio));
    if (ratio >= TILE_ASPECT) {
      setStyle(m, "width", "100%");
      setStyle(m, "height", "auto");
    } else {
      setStyle(m, "height", "100%");
      setStyle(m, "width", "auto");
    }
    return m;
  }

  function updateMini(m, win) {
    if (!m) { return; }
    if (m._cwTitle) { setText(m._cwTitle, win.title); }
    var ratio = (win.w / win.h) * DESKTOP_ASPECT;
    setStyle(m, "aspectRatio", String(ratio));
    if (ratio >= TILE_ASPECT) {
      setStyle(m, "width", "100%");
      setStyle(m, "height", "auto");
    } else {
      setStyle(m, "height", "100%");
      setStyle(m, "width", "auto");
    }
    if (m._cwAllowsTag && win.minimized && !m._cwTag) {
      m._cwTag = el("span", "cw-mini-tag", "Minimized");
      m.appendChild(m._cwTag);
    } else if (m._cwTag && !win.minimized) {
      m.removeChild(m._cwTag);
      m._cwTag = null;
    }
  }

  /* App glyphs are drawn, never fetched: a class per shape, filled with
     ink. Apple's names identify the apps; none of Apple's art is used. */
  function buildAppIcon(app) {
    var i = el("div", "cw-appicon cw-glyph-" + app.glyph);
    i.setAttribute("aria-hidden", "true");
    return i;
  }

  function buildPanel() {
    var panel = el("div", "cw-panel");
    panel.appendChild(el("div", "cw-approw"));
    var fold = el("div", "cw-strip-fold");     /* the thing that opens */
    fold.appendChild(el("div", "cw-strip"));
    panel.appendChild(fold);
    return panel;
  }

  /* The visitor's own time. 9:41 is Apple's keynote clock and a nice
     wink, but this is a live demo rather than a keynote slide, and a
     clock that disagrees with the one two inches above it is exactly the
     kind of detail that quietly says "mock-up". Injectable so a test can
     pin it. */
  function clockText(now) {
    return (now || new Date()).toLocaleTimeString([], {
      hour: "numeric", minute: "2-digit",
    });
  }

  /* The date beside it, as the menu bar shows it: weekday, day, month,
     in the visitor's own locale. */
  function dateText(now) {
    return (now || new Date()).toLocaleDateString([], {
      weekday: "short", day: "numeric", month: "short",
    });
  }

  /* ====================================================================
     THE PROJECTOR

     One window on the desktop plays a film, and the film is the site's
     own: the five pixel flipbooks the hand-drawn hero (the "retro"
     easter egg) runs in its preview strips — the sky, the scrap, the
     cow, the disco man, and the last — played back to back as one clip.
     They stay vector, so they follow the screen's ink and paper into
     night and phosphor.

     The projector is what makes them one clip and one PICTURE: it holds
     the frame, steps it on each reel's own cadence, and paints the same
     frame onto every screen showing the film, so the window and its
     preview tiles are never out of step. That is the point of the film:
     the tile in the switcher shows it playing, which is what Crossway's
     live previews do.

     The reels are read out of the retro template at mount, so the
     figures live in one place. With no template — a page without the
     easter egg, or the test shim — the projector is inert and the
     window is a blank screen, which is still a window.
     ==================================================================== */

  /* The reels' canvas: every one of the five is drawn inside 44 by 23
     units, with a unit of margin around the pixels. */
  var REEL_BOX = "0 0 44 23";
  /* Each reel plays at least this long, in whole loops, before the next
     one: the ten-frame sky at half a second a frame is one loop, the
     four-frame cow at a third of a second is several. */
  var REEL_DWELL = 5;

  function collectReels(template) {
    var content = template && template.content;
    if (!content || !content.querySelectorAll) { return []; }
    var groups = content.querySelectorAll(".movie");
    var reels = [];
    for (var i = 0; i < groups.length; i++) {
      var g = groups[i];
      var frames = g.querySelectorAll(".frame").length;
      var slot = parseFloat((g.style && g.style.getPropertyValue("--slot")) || "") || 0.4;
      if (frames > 0) { reels.push({ frames: frames, slot: slot, node: g }); }
    }
    return reels;
  }

  /* A copy of one reel on its canvas. The frames are renamed so the
     retro hero's own animation rules leave them alone: here the
     projector, not the stylesheet, decides which frame shows. */
  function buildFilm(reel) {
    var NS = "http://www.w3.org/2000/svg";
    var svg = document.createElementNS(NS, "svg");
    svg.setAttribute("viewBox", REEL_BOX);
    svg.setAttribute("preserveAspectRatio", "xMidYMid meet");
    svg.setAttribute("class", "cw-film");
    svg.setAttribute("aria-hidden", "true");
    var g = reel.node.cloneNode(true);
    g.removeAttribute("class");
    g.removeAttribute("style");
    g.removeAttribute("transform");
    var cels = [];
    for (var i = 0; i < g.children.length; i++) {
      g.children[i].setAttribute("class", "cw-cel");
      cels.push(g.children[i]);
    }
    svg.appendChild(g);
    return { node: svg, cels: cels };
  }

  function createProjector(reels, o) {
    o = o || {};
    reels = reels || [];
    var film = o.film || buildFilm;
    var later = o.setTimeout || function (fn, ms) { return setTimeout(fn, ms); };
    var cancel = o.clearTimeout || function (h) { clearTimeout(h); };
    var screens = [];
    var at = 0, frame = 0, loop = 0, handle = null, running = false;

    function loops(reel) {
      return Math.max(1, Math.ceil(REEL_DWELL / (reel.frames * reel.slot)));
    }
    /* Disconnected screens are forgotten. Connected screens can still be
       inactive: keyed preview nodes deliberately remain in a closed strip,
       but hidden DOM is not a reason to keep requesting paint. */
    function alive() {
      screens = screens.filter(function (s) { return s.host.isConnected !== false; });
    }
    function paint(s) {
      s.cels.forEach(function (c, i) {
        var on = i === frame;
        if (c.classList.contains("is-on") !== on) { c.classList.toggle("is-on", on); }
      });
    }
    function load(s) {
      var reel = reels[at];
      s.host.textContent = "";
      s.cels = [];
      s.reel = at;
      if (!reel) { return; }
      var f = film(reel);
      s.host.appendChild(f.node);
      s.cels = f.cels;
    }
    /* A new screen, showing the frame every other screen shows. */
    function mount() {
      var s = { host: el("div", "cw-reel"), cels: [], reel: -1, active: true };
      s.host._cwProjectorScreen = s;
      load(s);
      paint(s);
      screens.push(s);
      return s.host;
    }
    /* Visibility is renderer state, not connectivity. Deactivation is a
       zero-write operation; reactivation catches the screen up once to the
       shared reel/frame without replacing the host or registering it twice. */
    function setActive(host, active) {
      var s = host && host._cwProjectorScreen;
      if (!s || screens.indexOf(s) < 0) { return; }
      active = !!active;
      if (s.active === active) { return; }
      s.active = active;
      if (!active) { return; }
      if (s.reel !== at) { load(s); }
      paint(s);
    }
    function step() {
      var reel = reels[at];
      if (!reel) { return; }
      frame += 1;
      if (frame >= reel.frames) {
        frame = 0;
        loop += 1;
        if (loop >= loops(reel)) {
          loop = 0;
          at = (at + 1) % reels.length;
        }
      }
      alive();
      screens.forEach(function (s) {
        if (!s.active) { return; }
        if (s.reel !== at) { load(s); }
        paint(s);
      });
    }
    function schedule() {
      var reel = reels[at];
      if (!running || !reel) { return; }
      handle = later(function () { handle = null; step(); schedule(); }, reel.slot * 1000);
    }
    function start() {
      if (running || !reels.length) { return; }
      running = true;
      schedule();
    }
    function stop() {
      running = false;
      if (handle !== null) { cancel(handle); handle = null; }
    }
    return {
      mount: mount, setActive: setActive,
      step: step, start: start, stop: stop, reels: reels,
      get reel() { return at; },
      get frame() { return frame; },
      get running() { return running; },
      get screens() { alive(); return screens.length; },
    };
  }

  function createRenderer(root, o) {
    var projector = (o && o.projector) || null;
    root.classList.add("cw-screen");
    root.textContent = "";

    /* The menu bar names the frontmost app, which is a second, quieter
       signal that a switch happened — useful when the raise itself is
       the only other evidence, as it is in native mode. */
    var menubar = el("div", "cw-menubar");
    /* The app name is a real button, and its menu holds the one item a
       demo of a switcher needs: Quit. Open or closed is view state, like
       the pane, and is rendered from it rather than toggled by hand. */
    var menuApp = el("button", "cw-menu-app");
    menuApp.setAttribute("type", "button");
    menuApp.setAttribute("aria-haspopup", "menu");
    menuApp.setAttribute("aria-expanded", "false");
    menubar.appendChild(menuApp);
    var menu = el("div", "cw-menu");
    menu.setAttribute("role", "menu");
    menu.hidden = true;
    var quitItem = el("button", "cw-menu-quit");
    quitItem.setAttribute("type", "button");
    quitItem.setAttribute("role", "menuitem");
    var quitLabel = el("span", "cw-menu-quit-label");
    quitItem.appendChild(quitLabel);
    quitItem.appendChild(el("span", "cw-menu-key", "\u2318Q"));
    menu.appendChild(quitItem);
    menubar.appendChild(menu);
    ["File", "Edit", "View", "Window", "Help"].forEach(function (m) {
      menubar.appendChild(el("span", "cw-menu-item", m));
    });
    menubar.appendChild(el("span", "cw-menu-spacer"));
    /* Crossway's own menu bar item, beside the clock where a status item
       sits: there while Crossway runs on this screen, gone in Native, as
       a quit menu-bar app's item is. Drawn, like every mark here. */
    var mark = el("span", "cw-menu-mark");
    mark.setAttribute("aria-hidden", "true");
    menubar.appendChild(mark);
    var date = el("span", "cw-menu-date", dateText());
    menubar.appendChild(date);
    var clock = el("span", "cw-menu-clock", clockText());
    menubar.appendChild(clock);

    var desktop = el("div", "cw-desktop");
    var grid = el("div", "cw-grid");
    var panel = buildPanel();
    var approw = panel.children[0];
    var fold = panel.children[1];
    var strip = fold.children[0];
    /* The Dock: the catalogue's apps in the Dock's own order with a dot
       under the running ones, then, past a separator, the minimized
       windows as the tiny pictures macOS keeps there. Chrome under the
       switcher, as on a Mac. */
    var dock = el("div", "cw-dock");
    dock.setAttribute("role", "toolbar");
    dock.setAttribute("aria-label", "Dock");
    var dockApps = el("div", "cw-dock-apps");
    var dockSep = el("i", "cw-dock-sep");
    dockSep.setAttribute("aria-hidden", "true");
    var dockMins = el("div", "cw-dock-mins");
    dock.appendChild(dockApps);
    dock.appendChild(dockSep);
    dock.appendChild(dockMins);
    /* The blur behind an open switcher: one layer over the whole screen,
       under the grid and the pane (see .cw-backdrop). */
    var backdrop = el("div", "cw-backdrop");
    backdrop.setAttribute("aria-hidden", "true");
    root.appendChild(menubar);
    root.appendChild(desktop);
    root.appendChild(dock);
    root.appendChild(backdrop);
    root.appendChild(grid);
    root.appendChild(panel);

    var cache = new Map();
    var appCache = new Map();
    var stripCache = new Map();
    var gridCache = new Map();
    var gridRowsKey = null, gridRowsIdx = null;
    var dockMinCache = new Map();

    /* Reconcile repeated surfaces by model identity. Reordering is a DOM
       mutation too, so an already-correct child list takes the zero-write
       path; a selection-only draw changes classes on retained nodes and
       leaves every thumbnail and projector mount in place. */
    function reconcile(parent, items, nodes, key, build, update, dispose) {
      var wanted = [];
      var alive = new Set();
      items.forEach(function (item, i) {
        var id = key(item);
        alive.add(id);
        var node = nodes.get(id);
        if (!node) {
          node = build(item, i);
          nodes.set(id, node);
        }
        update(node, item, i);
        wanted.push(node);
      });
      nodes.forEach(function (node, id) {
        if (!alive.has(id)) {
          if (dispose) { dispose(node, id); }
          if (node.parentNode === parent) { parent.removeChild(node); }
          nodes.delete(id);
        }
      });
      var ordered = parent.children.length === wanted.length &&
        wanted.every(function (node, i) { return parent.children[i] === node; });
      if (!ordered) { wanted.forEach(function (node) { parent.appendChild(node); }); }
    }

    function setMiniProjectorActive(mini, active) {
      if (projector && projector.setActive && mini && mini._cwProjectorHost) {
        projector.setActive(mini._cwProjectorHost, active);
      }
    }
    function setCachedProjectorsActive(nodes, active) {
      nodes.forEach(function (node) { setMiniProjectorActive(node._cwMini, active); });
    }
    function deactivateCachedMini(node) {
      setMiniProjectorActive(node && node._cwMini, false);
    }

    function render(state, view) {
      /* The menu bar names the ACTIVE app, apps[0], the one thing every
         surface reads: an app whose windows are all minimized or closed
         stays active on a Mac, and only an empty desktop names nothing. */
      var active = state.apps.length ? state.apps[0] : null;
      setText(menuApp, active ? active.name : "");
      /* No app, no menu: there is nothing to quit. */
      var menuOpen = !!(view && view.menuOpen) && !!active;
      setAttr(menuApp, "aria-expanded", menuOpen ? "true" : "false");
      if (menu.hidden !== !menuOpen) { menu.hidden = !menuOpen; }
      setText(quitLabel, active ? "Quit " + active.name : "");
      setText(date, dateText());
      setText(clock, clockText());
      if (mark.hidden !== !state.crosswayEnabled) { mark.hidden = !state.crosswayEnabled; }

      /* A minimized window is off the desktop entirely, in the Dock, so
         it is not drawn. */
      var onDesktop = state.windows.filter(function (w) { return !w.minimized; });

      /* Stack by MRU: index 0 is frontmost. Reusing elements keyed by id
         means a raise is one z-index write, not a rebuild. */
      var count = onDesktop.length;
      onDesktop.forEach(function (win, i) {
        var e = cache.get(win.id);
        if (!e) {
          e = buildWindow(win, projector);
          cache.set(win.id, e);
          desktop.appendChild(e);
        }
        placeWindow(e, win);
        setStyle(e, "zIndex", String(count - i));
        e.classList.toggle("is-front", i === 0);
        e.classList.toggle("is-zoomed", !!win.zoomed);
      });

      /* Drop anything no longer in the model. Nothing does this today,
         but a renderer that only ever adds is a leak waiting for the
         first feature that removes a window. */
      cache.forEach(function (e, id) {
        if (!onDesktop.some(function (w) { return w.id === id; })) {
          if (e.parentNode) { e.parentNode.removeChild(e); }
          cache.delete(id);
        }
      });

      renderPanel(state, view || {});
      renderGrid(state);
      renderDock(state);
      /* Behind an open switcher the desktop goes soft by the blur the
         bezel sets. The system's own switcher blurs nothing. */
      var switching = state.crosswayEnabled &&
        (state.mode === MODE.APP || state.mode === MODE.WINDOW || state.mode === MODE.GRID);
      root.classList.toggle("is-switching", switching);
    }

    /* Idempotent like the desktop: one button per app, created once and
       thereafter only told whether its app is running; the minimized
       pictures are few and are rebuilt. */
    var dockCache = new Map();
    function renderDock(state) {
      var order = DOCK.filter(function (id) {
        return state.catalogue.some(function (a) { return a.id === id; });
      });
      order.forEach(function (id, i) {
        var app = state.catalogue.find(function (a) { return a.id === id; });
        var b = dockCache.get(id);
        if (!b) {
          b = el("button", "cw-dock-app");
          b.setAttribute("type", "button");
          b.dataset.app = id;
          b.appendChild(buildAppIcon(app));
          /* The Dock wears the badge the row and the grid wear. */
          if (app.badge) {
            var badge = el("span", "cw-dock-badge", String(app.badge));
            badge.setAttribute("aria-hidden", "true");
            b.appendChild(badge);
          }
          var dot = el("i", "cw-dock-dot");
          dot.setAttribute("aria-hidden", "true");
          b.appendChild(dot);
          dockCache.set(id, b);
        }
        if (dockApps.children[i] !== b) { dockApps.appendChild(b); }
        var running = state.apps.some(function (a) { return a.id === id; });
        b.classList.toggle("is-running", running);
        setAttr(b, "aria-label", running ? app.name : app.name + ", not running");
      });
      var mins = state.windows.filter(function (w) { return w.minimized; });
      if (dockSep.hidden !== !mins.length) { dockSep.hidden = !mins.length; }
      reconcile(dockMins, mins, dockMinCache,
        function (w) { return w.id; },
        function (w) {
          var b = el("button", "cw-dock-min");
          b.setAttribute("type", "button");
          b.dataset.win = w.id;
          b._cwMini = buildMini(w, { tag: false }, projector);
          b.appendChild(b._cwMini);
          return b;
        },
        function (b, w) {
          setAttr(b, "aria-label", "Restore " + w.title);
          updateMini(b._cwMini, w);
        }, deactivateCachedMini);
    }

    /* The exposé. A FLAT list frozen when the session opened, so the
       tiles cannot reshuffle under the visitor as the MRU changes — the
       index the reducer carries points into that snapshot, not into the
       live order. As in the app since 2.1: each tile is its window's
       shape at one height, its app's icon beside its title under the
       picture, and the rows are evened out and centred in a pane that
       hugs them. */
    function buildGridCell(state, w) {
      var app = state.apps.find(function (a) { return a.id === w.app; });
      var cell = el("div", "cw-gcell");
      cell.dataset.win = w.id;
      var shot = el("div", "cw-gshot");
      cell._cwMini = buildMini(w, null, projector);
      shot.appendChild(cell._cwMini);
      cell._cwShot = shot;
      cell.appendChild(shot);
      var foot = el("div", "cw-gfoot");
      if (app) {
        var mark = el("div", "cw-gbadge");
        mark.appendChild(buildAppIcon(app));
        if (app.badge) {
          mark.appendChild(el("span", "cw-gdot", String(app.badge)));
        }
        foot.appendChild(mark);
      }
      cell._cwTitle = el("span", "cw-gtitle", w.title);
      foot.appendChild(cell._cwTitle);
      cell.appendChild(foot);
      return cell;
    }

    /* Each row a .cw-grow, its tiles in order. A tile moves only when its
       row changes, so a selection step moves nothing. */
    function placeGridRows(rows) {
      rows.forEach(function (cells, r) {
        var row = grid.children[r];
        if (!row) { row = el("div", "cw-grow"); grid.appendChild(row); }
        var ordered = row.children.length === cells.length &&
          cells.every(function (c, i) { return row.children[i] === c; });
        if (!ordered) { cells.forEach(function (c) { row.appendChild(c); }); }
      });
      while (grid.children.length > rows.length) {
        grid.removeChild(grid.children[grid.children.length - 1]);
      }
    }

    /* The rows for these tiles, measured on the page: the tile height, the
       gap between tiles and the pane's widest row (its max-width, less its
       padding). Null without layout, which leaves them in one row. */
    function measureGridRows(cells, windows) {
      var row = grid.children[0], screen = grid.parentNode;
      var shot = cells[0]._cwShot;
      if (typeof getComputedStyle !== "function" || !row || !screen ||
          !shot.getBoundingClientRect || !screen.getBoundingClientRect) { return null; }
      var h = shot.getBoundingClientRect().height;
      var pane = getComputedStyle(grid);
      var room = screen.getBoundingClientRect().width;
      var cap = pane.maxWidth;
      if (/%$/.test(cap)) { room *= parseFloat(cap) / 100; } else if (/px$/.test(cap)) { room = parseFloat(cap); }
      room -= parseFloat(pane.paddingLeft) + parseFloat(pane.paddingRight);
      if (!(h > 0) || !(room > 0)) { return null; }
      var widths = windows.map(function (w) { return Math.round(tileAspect(w) * h); });
      return gridRows(widths, Math.round(parseFloat(getComputedStyle(row).columnGap) || 0), Math.floor(room));
    }

    function renderGrid(state) {
      var on = state.mode === MODE.GRID;
      grid.classList.toggle("is-open", on);
      setAttr(grid, "aria-hidden", on ? "false" : "true");
      if (grid.inert !== !on) { grid.inert = !on; }
      var windows = on ? state.gridWindows : [];
      var alive = new Set();
      var cells = windows.map(function (w, i) {
        alive.add(w.id);
        var cell = gridCache.get(w.id);
        if (!cell) {
          cell = buildGridCell(state, w);
          gridCache.set(w.id, cell);
        }
        cell.classList.toggle("is-sel", i === state.gridIndex);
        updateMini(cell._cwMini, w);
        setText(cell._cwTitle, w.title);
        setStyle(cell._cwShot, "width", "calc(var(--cw-tile-h) * " + tileAspect(w).toFixed(4) + ")");
        return cell;
      });
      gridCache.forEach(function (cell, id) {
        if (!alive.has(id)) {
          deactivateCachedMini(cell);
          if (cell.parentNode) { cell.parentNode.removeChild(cell); }
          gridCache.delete(id);
        }
      });
      if (!cells.length) {
        placeGridRows([]);
        gridRowsKey = null;
        return;
      }
      /* Broken once per set of windows: as the app's grid, once it is up a
         step never re-breaks its rows. */
      var key = windows.map(function (w) { return w.id; }).join(" ");
      if (key !== gridRowsKey) {
        placeGridRows([cells]);
        gridRowsIdx = measureGridRows(cells, windows) || [cells.map(function (c, i) { return i; })];
        gridRowsKey = key;
      }
      placeGridRows(gridRowsIdx.map(function (row) { return row.map(function (i) { return cells[i]; }); }));
      setCachedProjectorsActive(gridCache, true);
    }

    /* The panel. Two independent visibilities, which is the whole of
       the timing:

         the ROW appears the instant a session opens, and
         the STRIP first drops once the selection has rested for
         PREVIEW_DELAY. After it has appeared, an advance folds it,
         and it drops again with the new app's windows after the next
         PREVIEW_DELAY of rest, as the app's own pane does.

       Window mode is the exception the app itself makes: cmd-backtick
       shows its strip in one frame, because the strip IS the point of
       that command rather than a bloom on top of it. */
    function renderPanel(state, view) {
      var open = state.mode === MODE.APP || state.mode === MODE.WINDOW;
      panel.classList.toggle("is-open", open);
      panel.classList.toggle("is-native", !state.crosswayEnabled);
      setAttr(panel, "aria-hidden", open ? "false" : "true");
      if (panel.inert !== !open) { panel.inert = !open; }
      if (!open) {
        fold.classList.remove("is-dropped");
        setAttr(strip, "aria-hidden", "true");
        if (!strip.inert) { strip.inert = true; }
        setCachedProjectorsActive(stripCache, false);
        return;
      }

      /* App row, in MRU order, selection ringed. */
      state.apps.forEach(function (app, i) {
        var e = appCache.get(app.id);
        if (!e) {
          e = el("div", "cw-app");
          e.dataset.app = app.id;
          e.appendChild(buildAppIcon(app));
          /* Badged apps wear their Dock count whether or not they are
             selected, exactly as in the row, where the badge sits above
             everything else on the icon. */
          if (app.badge) {
            e.appendChild(el("span", "cw-abadge", String(app.badge)));
          }
          e.appendChild(el("span", "cw-app-name", app.name));
          appCache.set(app.id, e);
        }
        if (approw.children[i] !== e) { approw.appendChild(e); }
        e.classList.toggle("is-sel", i === state.appIndex);
      });
      /* An app that has quit leaves the row, cell and cache both: the
         loop above only adds and reorders, so without this a quit
         Terminal stays in the row wearing its old selection. */
      appCache.forEach(function (e, id) {
        if (!state.apps.some(function (a) { return a.id === id; })) {
          if (e.parentNode) { e.parentNode.removeChild(e); }
          appCache.delete(id);
        }
      });

      /* The strip belongs to the highlighted app. Native mode never gets
         one at all — that absence is the comparison. */
      var wins = state.crosswayEnabled
        ? windowsForApp(state, state.apps[state.appIndex].id)
        : [];
      /* Reserve the widest strip any app in this session can produce, so
         the pane is one fixed size for the whole session and the app row
         never moves under the pointer as you tab. Cleared when there is
         no strip at all, which is what native mode looks like. */
      var widest = 0;
      if (state.crosswayEnabled) {
        state.apps.forEach(function (a) {
          var n = windowsForApp(state, a.id).length;
          if (n > widest) { widest = n; }
        });
      }
      setStyle(strip, "minWidth", widest
        ? "calc(" + widest + " * var(--cw-strip-w) + " +
          (widest - 1) + " * var(--cw-strip-gap))"
        : "");

      /* Three phases keep content, geometry and readiness independent.
         `paneOpen` is kept as a renderer-only compatibility seam for
         tests and embedders that read one flag rather than the phases. */
      var phase = view.panePhase ||
        (view.paneOpen ? PANE_PHASE.CURRENT : PANE_PHASE.CLOSED);
      if (state.mode === MODE.WINDOW) { phase = PANE_PHASE.CURRENT; }
      var current = phase === PANE_PHASE.CURRENT;
      var dropped = wins.length > 0 && current;

      /* Reconcile only while the strip is dropped. On an app advance it
         FOLDS (the scheduler below), and the tiles already there stay
         mounted and fold away with it: rebuilding the NEXT app inside a
         collapsing pane would show those windows, take them away with
         the fold, and build them once more at the drop, which flashes.
         The drop after the rest performs one keyed refresh to the app
         then selected, so no intermediate selection creates or destroys
         preview nodes. */
      if (dropped) {
        reconcile(strip, wins, stripCache,
          function (w) { return w.id; },
          function (w) {
            var tile = el("div", "cw-tile");
            var wrap = el("div", "cw-tile-wrap");
            wrap.dataset.win = w.id;
            wrap._cwMini = buildMini(w, null, projector);
            tile.appendChild(wrap._cwMini);
            wrap.appendChild(tile);
            wrap._cwTitle = el("span", "cw-tile-title", w.title);
            wrap.appendChild(wrap._cwTitle);
            return wrap;
          },
          function (wrap, w, i) {
            wrap.classList.toggle("is-sel", state.mode === MODE.WINDOW && i === state.windowIndex);
            updateMini(wrap._cwMini, w);
            setText(wrap._cwTitle, w.title);
          }, deactivateCachedMini);
      }

      fold.classList.toggle("is-dropped", dropped);
      setAttr(strip, "aria-hidden", dropped ? "false" : "true");
      var stripInert = !dropped;
      if (strip.inert !== stripInert) { strip.inert = stripInert; }
      setCachedProjectorsActive(stripCache, dropped);
    }

    return {
      render: render, desktop: desktop, menubar: menubar, clock: clock, date: date, mark: mark, screen: root,
      dock: dock,
      /* The switcher's surfaces, for the mouse. */
      panel: panel, approw: approw, strip: strip, grid: grid,
      /* The menu's parts, for the wiring. */
      menu: { button: menuApp, panel: menu, quit: quitItem },
    };
  }

  /* ====================================================================
     A FEW MEASUREMENTS THE RENDERER SHARES WITH THE STYLESHEET
     ==================================================================== */

  /* A thumbnail slot is landscape, like the windows it holds, and the
     app's own tiles are 180 x 112. The fixtures' w/h are
     percentages of the DESKTOP, so a window's real aspect is its
     percentage ratio times the desktop's own: the 8:5 screen less the
     menu bar and the Dock's band (--cw-dock-band, 10.4cqw) is about 2.
     Without that factor a 50%x50% window would come out square when it
     is actually wide. */
  var TILE_ASPECT = 16 / 10;
  var DESKTOP_ASPECT = 2.0;

  /* An exposé tile is its window's shape at the grid's one tile height,
     the aspect clamped as the app clamps it (TileShape: 3:4 to 2.4:1). */
  var TILE_ASPECT_MIN = 0.75;
  var TILE_ASPECT_MAX = 2.4;
  function tileAspect(win) {
    var ratio = (win.w / win.h) * DESKTOP_ASPECT;
    return Math.min(TILE_ASPECT_MAX, Math.max(TILE_ASPECT_MIN, ratio));
  }

  /* The exposé's rows, as the app breaks them (TilePacker's evenRows): the
     fewest rows the tiles need when each is filled in turn at `measure`,
     then made as even as the tiles' order allows, the upper the longer on
     a tie, so a window never sits alone in a wide empty band. Widths, gap
     and measure in whole pixels; each row a list of tile indices. */
  function gridRows(widths, gap, measure) {
    var n = widths.length, i, r;
    if (!n) { return []; }
    var limit = Math.max(measure, Math.max.apply(null, widths));
    var count = 1, filled = widths[0];
    for (i = 1; i < n; i++) {
      if (filled + gap + widths[i] > limit) { count++; filled = widths[i]; } else { filled += gap + widths[i]; }
    }
    var span = function (from, to) { var out = []; for (var k = from; k < to; k++) { out.push(k); } return out; };
    if (count === 1) { return [span(0, n)]; }
    /* cost[i]: the least sum of squared row widths for tiles i... in the rows
       added so far; ends[r][i]: where the first of those rows ends. */
    var cost = [], ends = [];
    for (i = 0; i <= n; i++) { cost.push(i === n ? 0 : Infinity); }
    for (r = 0; r < count; r++) {
      var next = [], nextEnds = [];
      for (i = 0; i <= n; i++) { next.push(Infinity); nextEnds.push(n); }
      for (var start = 0; start < n; start++) {
        var row = widths[start];
        for (var end = start + 1; end <= n; end++) {
          var total = cost[end] + row * row;
          if (total <= next[start] && isFinite(total)) { next[start] = total; nextEnds[start] = end; }
          if (end === n) { break; }
          row += gap + widths[end];
          if (row > limit) { break; }
        }
      }
      cost = next;
      ends.push(nextEnds);
    }
    var rows = [], from = 0;
    ends.reverse().forEach(function (e) { rows.push(span(from, e[from])); from = e[from]; });
    return rows;
  }

  /* How long a tapped cap stays struck. Long enough to see, short enough
     to keep up with a burst. */
  var STRIKE_MS = 240;
  /* How long a key that is still down from the last tap stays UP before
     the next tap presses it again: the up-stroke's own 70ms, so every
     tap in a quick burst shows as a lift and a press. */
  var RESTRIKE_MS = 70;
  /* How long after the last tap a held modifier lets itself go, which
     is what commits. The modifier caps are art and take no click, so a
     visitor taps, looks, and the switch lands, the way it does when a
     hand comes off the real key. */
  var LET_GO_MS = 1800;

  /* ====================================================================
     THE SCHEDULER

     The only place in this file that knows about time, and it owns
     exactly one timer. The rule it implements:

       the app row appears the INSTANT a session opens — no show-delay
       gate, because a click is 80-120ms and would straddle the real
       100ms, showing or hiding chrome unpredictably on identical
       gestures; and

       the preview strip first drops after PREVIEW_DELAY; once visible,
       every advance FOLDS it, as the app's does, and it drops again with
       the newly selected app's windows after PREVIEW_DELAY of rest.

     Advancing therefore restarts the clock, which is what makes a fast
     walk through the row stay calm instead of rebuilding intermediate
     panes, and the previous app's windows never stand under the next
     app's name, as they would if the strip stayed open and dimmed
     through the whole delay. Window mode is exempt: cmd-backtick shows its strip at once,
     because there the strip is the command rather than a bloom on it.
     ==================================================================== */
  function createController(opts) {
    var stage = createStage(opts.fixtures);
    var renderer = createRenderer(opts.root, { projector: opts.projector || null });
    var panePhase = PANE_PHASE.CLOSED;
    var menuOpen = false;
    var timer = null;
    var status = opts.status || null;
    /* Whether to keep the sentence to itself: the page says so while the
       automatic demo drives (mountHero). */
    var quiet = opts.quiet || function () { return false; };
    var spoken = "";
    var lastCommit = null;

    function draw() { renderer.render(stage.state, { panePhase: panePhase, menuOpen: menuOpen }); }

    function clearDrop() {
      if (timer !== null) { clearTimeout(timer); timer = null; }
    }

    function closePane() {
      clearDrop();
      panePhase = PANE_PHASE.CLOSED;
    }

    function armDrop() {
      clearDrop();
      /* Waiting, whether or not the strip was open: an open strip folds
         now, and the drop below brings it back with the app that is
         selected when the visitor rests. */
      panePhase = PANE_PHASE.WAITING;
      timer = setTimeout(function () {
        timer = null;
        panePhase = PANE_PHASE.CURRENT;
        draw();
      }, PREVIEW_DELAY);
    }

    /* One place decides what the timing should be after any input, so
       the rule cannot drift apart across the five entry points. */
    function settle(before) {
      var m = stage.state.mode;
      if (m === MODE.APP && stage.state.crosswayEnabled) {
        /* Re-arm on entering the row AND on every advance within it. */
        armDrop();
      } else if (m === MODE.WINDOW && stage.state.crosswayEnabled) {
        clearDrop();
        panePhase = PANE_PHASE.CURRENT;
      } else {
        closePane();
      }
      draw();
      announce();
      return before;
    }

    /* Only speak when the sentence actually changes: an advance per
       keystroke would otherwise bury the listener in near-identical
       announcements. */
    function announce() {
      var line = describeState(stage.state, lastCommit);
      if (line === spoken) { return; }
      spoken = line;
      if (quiet()) { return; }
      if (status) { status.textContent = line; }
    }

    function release() {
      var app = stage.selectedApp();
      var win = stage.selectedWindow();
      lastCommit = app ? { committedApp: app.name, committedWindow: win ? win.title : null } : null;
      stage.release();
      return settle();
    }

    /* A click on the desktop while the switcher is up is a click-away,
       as on a Mac: the session is abandoned, nothing is committed, and
       the window clicked comes forward on its own account. At rest the
       desktop's verbs are just the desktop's verbs. */
    function leave() {
      if (stage.state.mode === MODE.IDLE) { return false; }
      lastCommit = null;
      stage.escape();
      return true;
    }
    function after(left) { if (left) { settle(); } else { draw(); } return left; }

    return {
      get state() { return stage.state; },
      _spoken: function () { return spoken; },
      /* A shortcut closes the app menu, as Command-Tab does on a Mac: the
         demo's own taps included, which would otherwise run on under a
         menu the visitor left open. */
      press: function (shortcut, o) { menuOpen = false; stage.press(shortcut, o); return settle(); },
      advance: function (o) { stage.advance(o); return settle(); },
      escape: function () { lastCommit = null; stage.escape(); return settle(); },
      release: release,
      /* The mouse on the switcher's own surfaces: a hover re-selects,
         with the same fold-and-bloom an advance gets, and a pick selects
         and commits, exactly as letting go of the modifier would. */
      hoverApp: function (i) { stage.selectApp(i); return settle(); },
      hoverWindow: function (i) { stage.selectWindow(i); return settle(); },
      hoverGrid: function (i) { stage.selectGrid(i); return settle(); },
      pickApp: function (i) { stage.selectApp(i); return release(); },
      pickWindow: function (i) { stage.selectWindow(i); return release(); },
      pickGrid: function (i) { stage.selectGrid(i); return release(); },
      /* A click-away with nothing under it: the wallpaper. True when
         there was a session to abandon. */
      dismiss: function () { return after(leave()); },
      setCrosswayEnabled: function (on) { stage.setCrosswayEnabled(on); return settle(); },
      setIncludeMinimized: function (on) { stage.setIncludeMinimized(on); return settle(); },
      raiseWindow: function (id) { var left = leave(); stage.raiseWindow(id); return after(left); },
      closeWindow: function (id) { var left = leave(); stage.closeWindow(id); return after(left); },
      minimizeWindow: function (id) { var left = leave(); stage.minimizeWindow(id); return after(left); },
      zoomWindow: function (id) { var left = leave(); stage.zoomWindow(id); return after(left); },
      moveWindow: function (id, x, y) { stage.moveWindow(id, x, y); draw(); },
      resizeWindow: function (id, frame, from) { stage.resizeWindow(id, frame, from); draw(); },
      /* Through settle, not draw: a quit abandons the session, so the
         pane folds and the live region goes quiet with it. The menu the
         quit came from closes with it. */
      quitApp: function (id) { menuOpen = false; lastCommit = null; stage.quitApp(id); return settle(); },
      /* The Dock's verbs abandon a session the same way, so they settle. */
      launchApp: function (id) { menuOpen = false; lastCommit = null; stage.launchApp(id); return settle(); },
      activateApp: function (id) { menuOpen = false; lastCommit = null; stage.activateApp(id); return settle(); },
      restoreWindow: function (id) { menuOpen = false; lastCommit = null; stage.restoreWindow(id); return settle(); },
      /* The app menu: open, closed, or flipped. View state, like the pane. */
      setMenuOpen: function (on) { menuOpen = !!on && stage.state.apps.length > 0; draw(); },
      _menuOpen: function () { return menuOpen; },
      /* Test seam: the pane's visibility is timing, not switcher state,
         so it is not on `state` and needs its own window. */
      _paneOpen: function () {
        return panePhase === PANE_PHASE.CURRENT;
      },
      _panePhase: function () { return panePhase; },
      _pending: function () { return timer !== null; },
      draw: draw,
      stage: stage,
      renderer: renderer,
    };
  }

  /* ====================================================================
     THE KEYS

     macOS reserves these shortcuts at the OS level, so pressing them for
     real would switch the visitor's own apps rather than the demo's. So
     the visitor clicks the SHORTCUTS: four panes beside the screen, one per
     shortcut, each drawing its two keys. A click on a pane is one more tap
     of its key (Tab or backtick) with its modifier held: the modifier
     goes down first if it is not already, and stays down, and a pause
     after the last tap lets it go, which is what commits, exactly as
     releasing the real key does. Tapping repeatedly is what walks the
     switcher, so every click is one more tap. A held modifier plus a
     tapped key is one press of that shortcut, and the reducer already
     knows whether that opens, advances or descends, so this hands the
     shortcut straight over rather than deciding for it.

     Only one modifier is ever held. Holding the other lets the first go
     first, so the new shortcut starts from rest.

     Without Crossway the ⌥ panes are unavailable: aria-disabled rather
     than the disabled attribute, deliberately, so they stay focusable;
     greyed rather than hidden, because a key you cannot have is the
     pitch. The panes light the shortcut in effect, and say what the shortcut
     does in whichever world is on the screen.
     ==================================================================== */
  function wireKeys(rail, controller, o) {
    o = o || {};
    var later = o.setTimeout || function (fn, ms) { return setTimeout(fn, ms); };
    var cancel = o.clearTimeout || function (h) { clearTimeout(h); };
    var noop = function () {};
    if (!rail) {
      return { hold: noop, tap: noop, clear: noop, sync: noop, _held: function () { return null; } };
    }
    function attr(el, name) { return el && el.getAttribute ? el.getAttribute(name) : null; }
    /* The keys, by what they tap. In the page these are the four PANES
       (each a button carrying data-key, the key it taps, and data-group,
       the modifier it holds), so Tab and backtick each come once PER
       GROUP and are a LIST, each entry carrying its group. A rail
       without groups, the tests' four-key rail, has one ungrouped cap
       per key, which serves whichever modifier is held, and a cap each
       for the two modifiers. */
    var keys = {};
    var caps = { tab: [], tick: [] };
    Array.prototype.forEach.call(rail.querySelectorAll("[data-key]"), function (b) {
      var k = b.getAttribute("data-key");
      if (caps[k]) { caps[k].push(b); } else { keys[k] = b; }
    });
    /* The group boxes themselves, for the ⌥ one's off state. Looked up
       by class, then kept only if they carry a group: a test rail's
       querySelectorAll answers every non-key selector with its rows. */
    var groups = Array.prototype.filter.call(rail.querySelectorAll(".cw-group"), function (g) {
      return attr(g, "data-group") !== null && attr(g, "data-key") === null;
    });
    var rows = Array.prototype.slice.call(rail.querySelectorAll("[data-shortcut]"));
    var held = null;      /* "cmd", "opt", or null: the modifier being held */
    var last = null;      /* the shortcut the last tap made; see inEffect() */
    var letGoHandle = null; /* the pause that lets a held modifier go */
    /* The pane whose shortcut the held modifier is making: the one tapped
       last. Only its modifier cap is drawn held; the box's other pane
       shares the modifier but was not pressed. */
    var holding = null;

    function native() { return !controller.state.crosswayEnabled; }
    /* WHICH ROW LIGHTS: the shortcut in effect, read from the reducer's own
       state rather than from the last pane tapped. A tap inside an open
       session can change what is running or only advance it (⌥` in the
       all-windows grid switches to the app's grid, the same shortcut again
       walks it; the grid can also refuse to switch when the front app
       has no windows), so the reducer's mode and scope, not the tap,
       say which pane is in effect.
       Reading the state also gets the ⌘ side right for free, since there
       backtick genuinely descends into window mode and Tab genuinely
       returns to the app row, and the mode says so.

       Native's ⌘` is the one shortcut that leaves no session behind — the
       raise is the whole event — so there, and only there, the last tap
       is all there is to light. */
    function inEffect() {
      var st = controller.state;
      if (st.mode === MODE.APP) { return "cmd-tab"; }
      if (st.mode === MODE.WINDOW) { return "cmd-tick"; }
      if (st.mode === MODE.GRID) { return st.gridScope === "app" ? "opt-tick" : "opt-tab"; }
      return native() ? last : null;
    }
    function cls(el, name, on) { if (el && el.classList) { el.classList.toggle(name, on); } }
    /* The key a tap of `k` strikes: the held group's own pane, else an
       ungrouped cap, else whichever is first. */
    function capFor(k, m) {
      var list = caps[k] || [];
      var i;
      for (i = 0; i < list.length; i++) { if (attr(list[i], "data-group") === m) { return list[i]; } }
      for (i = 0; i < list.length; i++) { if (attr(list[i], "data-group") === null) { return list[i]; } }
      return list[0] || null;
    }

    /* Runs on every hold, tap and let-go, so every write goes through
       setAttr, setText or a class toggle, which leave an element alone
       when it already says what it should. */
    function sync() {
      var off = native();
      ["cmd", "opt"].forEach(function (m) {
        var k = keys[m];
        if (!k) { return; }
        var on = held === m;
        /* A rail with modifier caps of its own (the tests' four-key
           rail; the page draws its modifiers inside the panes and marks
           the pane that holds one instead, below): lit while held, and
           that is all they do. data-held is for the rendered suite's
           probes. */
        setAttr(k, "data-held", on ? "true" : "false");
        cls(k, "is-held", on);
      });
      ["tab", "tick"].forEach(function (k) {
        caps[k].forEach(function (b) {
          /* The ⌥ group's panes go with the ⌥ key: a pane you can press
             in a box whose modifier you cannot have would be a key that
             does nothing. */
          if (attr(b, "data-group") === "opt") { setAttr(b, "aria-disabled", off ? "true" : "false"); }
          /* The pane that made the shortcut draws its modifier held: the
             key stays down for as long as the shortcut does, moves with the
             next tap to the pane that makes it, and comes up when the
             pause lets it go. */
          cls(b, "is-holding", held !== null && b === holding);
        });
      });
      groups.forEach(function (g) {
        cls(g, "is-off", off && attr(g, "data-crossway-only") === "1");
      });
      var lit = inEffect();
      rows.forEach(function (r) {
        cls(r, "is-active", attr(r, "data-shortcut") === lit);
        /* That frame is the row's one mark: a held modifier does not
           mark its rows "ready", so the frame says only which command
           is in effect. */
        cls(r, "is-off", off && attr(r, "data-crossway-only") === "1");
        /* The ⌘ sentences say what the shortcut does in the world on the
           screen. */
        var what = r.querySelector ? r.querySelector(".cw-legend-what") : null;
        var alt = attr(r, "data-what-native");
        if (what && alt) { setText(what, off ? alt : attr(r, "data-what")); }
      });
    }

    /* A tapped key goes down for a beat and comes back up, which is the
       only feedback that a second tap of the same shortcut did anything.
       The class goes on the pane, whose key cap it presses. The timer
       lives on the element: with a Tab in each group, a timer keyed by
       name would let one strike lift the other.

       A tap that lands while the key is still down from the last one
       LIFTS it first and presses it again RESTRIKE_MS later, so a burst
       of taps is a burst of presses: re-arming the timer alone would
       keep the key down through the whole burst, and the feedback the
       strike exists for would disappear exactly when the visitor is
       tapping. */
    function strike(b) {
      if (!b || !b.classList) { return; }
      if (b._cwStrike) { clearTimeout(b._cwStrike); b._cwStrike = null; }
      if (b._cwRestrike) { clearTimeout(b._cwRestrike); b._cwRestrike = null; }
      function press() {
        b.classList.add("is-struck");
        b._cwStrike = setTimeout(function () {
          b._cwStrike = null;
          b.classList.remove("is-struck");
        }, STRIKE_MS);
      }
      if (b.classList.contains("is-struck")) {
        b.classList.remove("is-struck");
        b._cwRestrike = setTimeout(function () { b._cwRestrike = null; press(); }, RESTRIKE_MS);
        return;
      }
      press();
    }

    /* hold(m) puts a modifier down, or lets it go if it is already down,
       which is what commits. Holding the other modifier lets this one go
       first. A pane reaches it through tap(); the autopilot and the
       tests call it directly. */
    function disarmLetGo() {
      if (letGoHandle !== null) { cancel(letGoHandle); letGoHandle = null; }
    }
    /* A visitor's tap starts the pause; the next tap restarts it; when
       it runs out the held modifier lets go, which commits. Only a
       CLICK on a pane arms it: the autopilot and the tests tap through
       the API and pace themselves. */
    function armLetGo() {
      disarmLetGo();
      letGoHandle = later(function () {
        letGoHandle = null;
        if (held !== null) { hold(held); }
      }, LET_GO_MS);
    }
    function hold(m) {
      if (m === "opt" && native()) { return; }
      if (held === m) {
        disarmLetGo();
        held = null; last = null; holding = null;
        controller.release();
      } else {
        if (held !== null) { controller.release(); }
        held = m; last = null; holding = null;
      }
      sync();
    }

    /* Tap a key: one more press of the held modifier's shortcut. With no
       modifier held there is no shortcut, and only the cap moves.

       A GROUP's key is a tap of that group's shortcut: if its
       modifier is not the one held, it goes down first, letting the
       other go as holding it by hand would, so the first click on any
       pane does something on the screen. A group whose modifier is
       unavailable (⌥ without Crossway) does nothing at all: its panes
       turn their clicks away before they get here (below), and the
       guard here is for the API. The autopilot and the social card tap
       without a group and get the plain rule. */
    function tap(k, e, group) {
      if (group && held !== group) {
        if (group === "opt" && native()) { return; }
        hold(group);
      }
      strike(capFor(k, held));
      if (held === null) { return; }
      holding = capFor(k, held);
      var shortcut = held + "-" + k;
      controller.press(shortcut, { shift: !!(e && e.shiftKey) });
      last = shortcut;
      sync();
    }

    /* click, not pointerdown: it carries Enter and Space for free, so the
       keyboard path needs no second implementation. */
    /* Only the panes take a click: a click on one holds its modifier and
       taps its key, and the pause after the last tap lets the modifier
       go. The modifiers have no control of their own.

       An unavailable pane (aria-disabled, the ⌥ ones without Crossway)
       stays focusable, so Enter and Space still reach its click: it
       turns them away here, before anything is struck or the pause of a
       held ⌘ is restarted. */
    ["tab", "tick"].forEach(function (k) {
      caps[k].forEach(function (b) {
        b.addEventListener("click", function (e) {
          if (attr(b, "aria-disabled") === "true") { return; }
          tap(k, e, attr(b, "data-group"));
          if (held !== null) { armLetGo(); }
        });
      });
    });
    sync();

    return {
      hold: hold,
      tap: tap,
      /* For the comparison switch, which ABANDONS the session in the
         reducer first: with nothing open the release here commits nothing
         and only drops the latch. */
      clear: function () {
        /* Only a session still open is committed; when the reducer has
           already ended it — a switch flip, a Dock click, a pick with
           the mouse — this just drops the latch. */
        disarmLetGo();
        if (held !== null && controller.state.mode !== MODE.IDLE) { controller.release(); }
        held = null; last = null; holding = null;
        sync();
      },
      sync: sync,
      _held: function () { return held; },
      _letGoPending: function () { return letGoHandle !== null; },
    };
  }

  /* The desktop, driven by the mouse. Clicking raises, the title bar
     drags, and the three lights close, minimize and zoom. Every one of
     them goes through the reducer, so what the switcher lists and what
     is on screen cannot drift apart.

     Drag maths is in PERCENT, because that is what the model stores and
     what keeps a window in the same relative place when the machine is
     resized. */
  /* How far inside a window's edge still counts as the edge, in the
     screen's own pixels: a resize grip you can hit without aiming. */
  var GRIP = 8;

  /* Which edges of a window a point is on: "l", "r", "t", "b", the
     corners as two letters ("tl", "br"), or "" for the inside. */
  function edgeAt(rect, x, y) {
    if (!rect || !rect.width) { return ""; }
    var v = y - rect.top <= GRIP ? "t" : rect.bottom - y <= GRIP ? "b" : "";
    var h = x - rect.left <= GRIP ? "l" : rect.right - x <= GRIP ? "r" : "";
    return v + h;
  }

  /* Which edge of THIS window a press would pull, if any. Two things
     edgeAt, which knows only a rectangle, cannot see.

     The corner the traffic lights sit in belongs to them: from the
     window's own corner out to where the title begins, and down to the
     foot of the title bar, no point is an edge. Were the grips to reach
     into it, a band over the lights and another beside the close light,
     the pointer would turn to a resize arrow on its way onto a light and
     a press a pixel off one would resize the window. What that corner holds
     outside the lights' slots is title bar, as it is on a Mac. It stops
     short of the right-hand grip, and no window is pulled smaller than
     floorFor allows, which keeps a grip of left edge under the bar and
     of top edge past the title's start: so every window resizes from
     every side and every corner but that one.

     A zoomed window has no edges at all: the zoom is the size, so a
     press never resizes it and the pointer shows no arrows over it. */
  function edgeFor(win, model, x, y) {
    if (!win || !win.getBoundingClientRect || !model || model.zoomed) { return ""; }
    var rect = win.getBoundingClientRect();
    var bar = win._cwBar, title = win._cwTitle;
    if (bar && title && bar.getBoundingClientRect && title.getBoundingClientRect) {
      var corner = Math.min(title.getBoundingClientRect().left, rect.right - GRIP);
      if (x < corner && y < bar.getBoundingClientRect().bottom) { return ""; }
    }
    return edgeAt(rect, x, y);
  }

  /* The least a window can be pulled to, in PIXELS, turned into the
     desktop's percent for the reducer: its title bar with two grips of
     body under it, so its left edge shows a grip under the bar and its
     foot another, and as wide as where its title begins plus two grips,
     so its top edge shows a grip past the lights' corner before the
     right-hand one. The reducer's floor is a share of the desktop, and on
     a phone's desktop a share alone would leave a window no taller than
     its bar, whose corner (edgeFor) would then take the whole of its left
     and top edges. */
  function floorFor(win, box) {
    var bar = win && win._cwBar, title = win && win._cwTitle;
    if (!bar || !title || !win.getBoundingClientRect || !bar.getBoundingClientRect || !title.getBoundingClientRect ||
        !box || !box.width || !box.height) { return null; }
    var rect = win.getBoundingClientRect();
    return { w: 100 * (title.getBoundingClientRect().left - rect.left + 2 * GRIP) / box.width,
             h: 100 * (bar.getBoundingClientRect().bottom - rect.top + 2 * GRIP) / box.height };
  }

  function wireDesktop(desktop, controller, onAct) {
    if (!desktop || typeof document === "undefined") { return { _drag: null }; }
    var drag = null;
    /* Whether a press landed while the switcher was up: then it was a
       click-away, and whoever holds the keys is told to let go. */
    function away(fn) {
      var open = controller.state.mode !== MODE.IDLE;
      fn();
      if (open && onAct) { onAct(); }
    }

    function within(node, cls) {
      while (node && node !== desktop) {
        if (node.classList && node.classList.contains(cls)) { return node; }
        node = node.parentNode;
      }
      return null;
    }

    desktop.addEventListener("pointerdown", function (e) {
      var win = within(e.target, "cw-win");
      if (!win) {
        /* The wallpaper: with the switcher up, a click-away. */
        away(function () { controller.dismiss(); });
        return;
      }
      var id = win.dataset.win;

      var light = within(e.target, "cw-light");
      if (light) {
        /* A light is not a drag handle and not a raise. */
        if (e.preventDefault) { e.preventDefault(); }
        if (e.stopPropagation) { e.stopPropagation(); }
        away(function () {
          if (light.classList.contains("cw-light-close")) { controller.closeWindow(id); }
          else if (light.classList.contains("cw-light-min")) { controller.minimizeWindow(id); }
          else { controller.zoomWindow(id); }
        });
        return;
      }

      away(function () { controller.raiseWindow(id); });

      var w = controller.state.windows.filter(function (x) { return x.id === id; })[0];
      if (!w || w.zoomed) { return; }
      var box = desktop.getBoundingClientRect();
      if (!box.width || !box.height) { return; }

      /* On an edge or a corner: a resize. The pointer pulls that edge;
         the reducer keeps the window a window and on the screen. */
      var edge = edgeFor(win, w, e.clientX, e.clientY);
      if (edge) {
        drag = { id: id, w: box.width, h: box.height, edge: edge, min: floorFor(win, box),
                 px: e.clientX, py: e.clientY, ox: w.x, oy: w.y, ow: w.w, oh: w.h };
      } else {
        if (!within(e.target, "cw-win-bar")) { return; }
        drag = { id: id, w: box.width, h: box.height,
                 px: e.clientX, py: e.clientY, ox: w.x, oy: w.y };
      }
      if (desktop.setPointerCapture) { desktop.setPointerCapture(e.pointerId); }
      if (e.preventDefault) { e.preventDefault(); }
    });

    desktop.addEventListener("pointermove", function (e) {
      if (!drag) {
        /* At rest, the cursor says what a press here would do: the
           window under the pointer wears the edge it is on. */
        var over = within(e.target, "cw-win");
        if (over && over.dataset) {
          var model = controller.state.windows.filter(function (x) { return x.id === over.dataset.win; })[0];
          over.dataset.edge = edgeFor(over, model, e.clientX, e.clientY);
        }
        return;
      }
      var dx = ((e.clientX - drag.px) / drag.w) * 100;
      var dy = ((e.clientY - drag.py) / drag.h) * 100;
      if (!drag.edge) {
        controller.moveWindow(drag.id, drag.ox + dx, drag.oy + dy);
        return;
      }
      var frame = { x: drag.ox, y: drag.oy, w: drag.ow, h: drag.oh };
      var from = drag.min ? { min: drag.min } : {};
      if (drag.edge.indexOf("l") >= 0) { frame.x += dx; frame.w -= dx; from.l = true; }
      if (drag.edge.indexOf("r") >= 0) { frame.w += dx; }
      if (drag.edge.indexOf("t") >= 0) { frame.y += dy; frame.h -= dy; from.t = true; }
      if (drag.edge.indexOf("b") >= 0) { frame.h += dy; }
      controller.resizeWindow(drag.id, frame, from);
    });

    var end = function (e) {
      if (!drag) { return; }
      if (desktop.releasePointerCapture && e && e.pointerId !== undefined) {
        try { desktop.releasePointerCapture(e.pointerId); } catch (err) { /* gone */ }
      }
      drag = null;
    };
    desktop.addEventListener("pointerup", end);
    desktop.addEventListener("pointercancel", end);

    return {
      _dragging: function () { return drag && drag.id; },
      _resizing: function () { return drag && drag.edge ? drag.edge : null; },
    };
  }

  /* The switcher's own surfaces, driven by the mouse: the app row, the
     window strip and the exposé grid. Hovering a cell re-selects it and
     clicking one activates it, as the app allows, under the app's own
     rule: the device that last physically acted owns the selection. A
     pane that opens or moves under a parked cursor makes the browser
     report a hover the visitor never made, so a hover counts only when
     the pointer's position actually changed since it was last seen
     anywhere on the screen. Clicks are always deliberate and always
     win, and a pick tells whoever holds the keys to let go. */
  /* The switcher cell a node is in, if any: an app in the row, a tile in
     the strip, or a tile in the exposé. */
  function cellOf(node, root) {
    while (node && node !== root) {
      var c = node.classList, d = node.dataset || {};
      if (c && c.contains("cw-app") && d.app) { return { kind: "app", id: d.app }; }
      if (c && c.contains("cw-tile-wrap") && d.win) { return { kind: "strip", id: d.win }; }
      if (c && c.contains("cw-gcell") && d.win) { return { kind: "grid", id: d.win }; }
      node = node.parentNode;
    }
    return null;
  }

  function wirePane(parts, controller, onAct) {
    var screen = parts && parts.screen, panel = parts && parts.panel, grid = parts && parts.grid;
    if (!panel && !grid) { return { _wired: false }; }
    var lastX = null, lastY = null;
    function indexOf(cell) {
      var st = controller.state;
      if (cell.kind === "app") {
        return st.apps.findIndex(function (a) { return a.id === cell.id; });
      }
      if (cell.kind === "strip") {
        var app = st.apps[st.appIndex];
        if (!app) { return -1; }
        return controller.stage.windowsForApp(app.id).findIndex(function (w) { return w.id === cell.id; });
      }
      return st.gridWindows.findIndex(function (w) { return w.id === cell.id; });
    }
    function hover(cell) {
      var i = indexOf(cell);
      if (i < 0) { return; }
      if (cell.kind === "app") { controller.hoverApp(i); }
      else if (cell.kind === "strip") { controller.hoverWindow(i); }
      else { controller.hoverGrid(i); }
    }
    function pick(cell) {
      var i = indexOf(cell);
      if (i < 0) { return; }
      if (cell.kind === "app") { controller.pickApp(i); }
      else if (cell.kind === "strip") { controller.pickWindow(i); }
      else { controller.pickGrid(i); }
      if (onAct) { onAct(); }
    }
    /* The position gate, over the whole screen: where the pointer was
       last seen is what a hover has to differ from. */
    function moved(e) {
      var x = e.clientX, y = e.clientY;
      if (x === lastX && y === lastY) { return false; }
      lastX = x; lastY = y;
      return true;
    }
    var track = screen || panel || grid;
    track.addEventListener("pointermove", function (e) {
      if (!moved(e)) { return; }
      var cell = cellOf(e.target, track);
      if (cell) { hover(cell); }
    });
    [panel, grid].forEach(function (root) {
      if (!root) { return; }
      root.addEventListener("click", function (e) {
        var cell = cellOf(e.target, root);
        if (cell) { pick(cell); }
      });
    });
    return { _wired: true, _last: function () { return [lastX, lastY]; } };
  }

  /* The menu bar's app menu. Click the app's name to open it, click its
     one item to quit the app, click anywhere else or press Escape to
     close it and quit nothing. `onQuit` lets the keypad drop its latch,
     since a quit abandons whatever session the keys were holding. */
  function wireMenubar(parts, controller, onQuit) {
    if (!parts || !parts.button) { return { _open: function () { return false; } }; }
    var stop = function (e) { if (e && e.stopPropagation) { e.stopPropagation(); } };
    parts.button.addEventListener("click", function (e) {
      stop(e);
      controller.setMenuOpen(!controller._menuOpen());
    });
    parts.quit.addEventListener("click", function (e) {
      stop(e);
      var active = controller.state.apps[0];
      if (!active) { return; }
      controller.quitApp(active.id);
      if (onQuit) { onQuit(active.id); }
    });
    /* A click anywhere on the screen that is not the menu closes it;
       the two listeners above stop their own clicks from getting here. */
    if (parts.screen) {
      parts.screen.addEventListener("click", function () {
        if (controller._menuOpen()) { controller.setMenuOpen(false); }
      });
    }
    var esc = function (e) {
      if (e && e.key === "Escape" && controller._menuOpen()) { controller.setMenuOpen(false); }
    };
    parts.button.addEventListener("keydown", esc);
    parts.quit.addEventListener("keydown", esc);
    return { _open: function () { return controller._menuOpen(); } };
  }

  /* The Dock, driven by the mouse: an app's icon launches it if it has
     quit and activates it if it is running (one click, one meaning, as
     on a Mac); a minimized window's picture restores it. One listener on
     the Dock, since its buttons come and go. `onAct` lets the keypad
     drop its latch: every one of these abandons the session. */
  function wireDock(dock, controller, onAct) {
    if (!dock) { return { _wired: false }; }
    dock.addEventListener("click", function (e) {
      var node = e && e.target;
      while (node && node !== dock) {
        var d = node.dataset || {};
        if (d.app) { controller.launchApp(d.app); if (onAct) { onAct(); } return; }
        if (d.win) { controller.restoreWindow(d.win); if (onAct) { onAct(); } return; }
        node = node.parentNode;
      }
    });
    return { _wired: true };
  }

  /* Blur behind the switcher, as the app has it. Four steps, because a
     continuous slider on a demo is a fiddle rather than a setting. Here
     each step has only its name: its radius is the stylesheet's (the
     .cw-screen[data-blur] rules), the one place the radii are written. */
  var BLUR_NAMES = ["None", "Light", "Medium", "Heavy"];

  /* Options are not shortcuts: they change what the switcher may REACH, or
     how it looks, rather than driving it. One handler for all of them,
     keyed by data-option, so a third option needs no new wiring. */
  function wireOptions(root, controller, screen, onAct) {
    if (!root) { return { sync: function () {} }; }
    var boxes = Array.prototype.slice.call(root.querySelectorAll("[data-option]"));
    /* The wheel, whose printed scale marks the word its cap is under, and
       the readout that names the step. Both live in the bezel, which the
       engine's rebuild at the breakpoint leaves alone. */
    var wheel = root.querySelector ? root.querySelector(".cw-slider") : null;
    var out = root.querySelector ? root.querySelector("#cw-blur-now") : null;

    /* The step is marked as data-blur on the screen, where the
       stylesheet turns it into the blur layer (and at None into no layer
       at all), and on the wheel; each write happens only when the step
       changes, so a thumb moved within one touches nothing. */
    function applyBlur(value) {
      var i = Math.max(0, Math.min(BLUR_NAMES.length - 1, Number(value) || 0));
      if (screen) { setAttr(screen, "data-blur", i); }
      if (wheel) { setAttr(wheel, "data-blur", i); }
      if (out) { setText(out, BLUR_NAMES[i]); }
      return i;
    }

    function sync() {
      /* Without Crossway there is nothing here to set: the system cannot
         reach a minimized window at all, and its switcher's blur is not
         ours. Shown but not offered, as the exposé buttons are. Each
         input is the one mark: the stylesheet dims the control around a
         disabled input and nothing else, so Interactive mode, which sits
         among the options but is not one, stays live. */
      var native = !controller.state.crosswayEnabled;
      boxes.forEach(function (b) { b.disabled = native; });
    }

    boxes.forEach(function (b) {
      var what = b.getAttribute("data-option");
      var handler = function () {
        if (what === "include-minimized") {
          /* The reducer abandons any session here; whoever holds the
             keys is told to let go, as after every other verb that
             ends one. */
          controller.setIncludeMinimized(b.checked);
          if (onAct) { onAct(); }
        }
        else if (what === "blur") { applyBlur(b.value); }
      };
      b.addEventListener("change", handler);
      /* A slider should follow the thumb, not wait for it to be let go. */
      if (what === "blur") { b.addEventListener("input", handler); applyBlur(b.value); }
    });

    sync();
    return { sync: sync, boxes: boxes, _blur: applyBlur };
  }

  /* ====================================================================
     THE COMPARISON SWITCH

     Two radios rather than a checkbox or a switch, because neither side
     is "off" — the visitor is choosing which of two worlds to look at.
     role=switch would announce one of them as unchecked, which is wrong
     about what this control means.

     Arrow keys move between the cells, as a radiogroup should.
     ==================================================================== */
  function wireToggle(container, controller, onChange) {
    if (!container) { return { set: function () {} }; }
    var cells = Array.prototype.slice.call(container.querySelectorAll("[data-mode]"));

    function set(mode) {
      var crossway = mode !== "native";
      cells.forEach(function (cell) {
        var on = (cell.getAttribute("data-mode") === mode);
        cell.setAttribute("aria-checked", on ? "true" : "false");
        /* Roving tabindex: a radiogroup is one tab stop, not two. */
        cell.setAttribute("tabindex", on ? "0" : "-1");
      });
      controller.setCrosswayEnabled(crossway);
      if (onChange) { onChange(crossway); }
    }

    /* One tab stop from the start, not from the first click: the roving
       tabindex follows whichever cell the markup ships checked. */
    cells.forEach(function (cell) {
      cell.setAttribute("tabindex", cell.getAttribute("aria-checked") === "true" ? "0" : "-1");
    });

    /* A click ANYWHERE on the control flips it: on the other half it
       chooses that side, on the checked half, a label or the knob it
       flips to the other. A slide switch is thrown, not aimed. */
    function checked() {
      var on = cells.find(function (cell) { return cell.getAttribute("aria-checked") === "true"; });
      return on ? on.getAttribute("data-mode") : "crossway";
    }
    function flip(e) {
      var node = e && e.target, mode = null;
      while (node && node !== container) {
        if (node.getAttribute && node.getAttribute("data-mode")) { mode = node.getAttribute("data-mode"); break; }
        node = node.parentNode;
      }
      var now = checked();
      if (!mode || mode === now) { mode = now === "native" ? "crossway" : "native"; }
      set(mode);
    }
    if (container.addEventListener) { container.addEventListener("click", flip); }

    cells.forEach(function (cell, i) {
      cell.addEventListener("keydown", function (e) {
        var back = (e.key === "ArrowLeft" || e.key === "ArrowUp");
        var fwd = (e.key === "ArrowRight" || e.key === "ArrowDown");
        if (!back && !fwd) { return; }
        e.preventDefault();
        var next = cells[(i + (fwd ? 1 : cells.length - 1)) % cells.length];
        set(next.getAttribute("data-mode"));
        if (next.focus) { next.focus(); }
      });
    });

    return { set: set, cells: cells, flip: flip };
  }

  /* ====================================================================
     THE AUTOMATIC DEMO

     Left alone, the demo demonstrates itself: an autopilot taps the
     same shortcuts a visitor clicks, at a visitor's pace (a little uneven,
     as a hand is), through seven scenes that use all four shortcuts. It
     opens on ⌘` twice through Safari's windows, Tab to Terminal and ⌘`
     once into its previews, then shows the All windows grid about ten
     seconds in, the view a visitor from Windows knows from Alt+Tab, and
     goes on through ⌥` and the rest. Each commit moves one window and its app to the
     front of the MRU, and the LAST FIVE are ordered so the desktop ends
     EXACTLY where it started: the loop ends in the state it began in and
     runs again from there, with no reset and no jump. Only windows of
     Safari, QuickTime and Terminal are ever committed, so nothing else
     can drift.

     Targets are named, not counted: a tap is repeated until the named
     app or window is selected, so a scene still lands if the visitor
     left the desktop rearranged.

     macOS Native has its own nine (DEMO_SCENES_NATIVE, below): the
     system has no ⌥ shortcuts and no strip to read, so those scenes are
     ⌘ alone and their targets name the window left IN FRONT rather
     than a selection. The switch chooses which loop runs, and flipping
     it between scenes starts the other from ITS first scene, since a
     loop only closes when it runs whole. The autopilot waits while the
     demo is scrolled away or the tab is hidden. Interactive mode, the
     button on the display's tray, turns the automatic demo off and back
     on; a press on the screen only makes it wait (wireDemoPause).
     ==================================================================== */
  var DEMO_SCENES = [
    /* The shape of every scene: Tab a few times, then backtick a few
       times, under one box. And the boxes ALTERNATE — the ⌘ and ⌥
       halves are intermixed rather than one being front-loaded — so a
       visitor who watches any two scenes sees both halves of the window
       used.
       Targets are named, not counted: a tap is repeated until the named
       app or window is selected, so a scene still lands if the visitor
       left the desktop rearranged; `min` taps first where the target
       would otherwise be one tap away, so the walk is seen.
       The loop closes because of its LAST FOUR commits, in this order:
       sa2, fd1, tm1, sa1. A commit moves its window to the front and
       its app to the front of the MRU, so the stack at the end is those
       four in reverse, then the windows nothing touched (tm2, and the
       two minimized). That is the desktop it started on. Everything
       before those four is free, which is what leaves the boxes room to
       alternate.
       1. VIEW APPLICATIONS: ⌘` twice through Safari's windows (counted,
       not named: the second is the minimized one only while minimized
       windows are included), Tab to Terminal, its previews opening, and
       ⌘` once to its second window, which comes forward. */
    { hold: "cmd", taps: [{ key: "tick", min: 2 }, { key: "tab", app: "terminal" }, { key: "tick", win: "tm2" }] },
    /* 2. VIEW WINDOWS: ⌥Tab, every window, three along to the film. It
       is seen playing in its tile, and letting go brings the mostly
       hidden window forward. */
    { hold: "opt", taps: [{ key: "tab", win: "sa2" }] },
    /* 3. Applications again: ⌘Tab a lap back to Safari, ⌘` a lap of its
       strip back to the film. Both walks seen whole, and a no-op for
       state, so it can sit anywhere in the loop. */
    { hold: "cmd", taps: [{ key: "tab", app: "safari" }, { key: "tick", win: "sa2" }] },
    /* 4. Windows again: ⌥`, the front app's own, a lap of Safari's
       three back to the film. Also a no-op. */
    { hold: "opt", taps: [{ key: "tick", win: "sa2" }] },
    /* 5. Applications: ⌘Tab two along to Finder, which has one window,
       so there is no strip to walk. */
    { hold: "cmd", taps: [{ key: "tab", app: "finder" }] },
    /* 6. Windows: ⌥Tab across everything to a Terminal window, which is
       the grid doing what the strip did in scene 1, from the other box. */
    { hold: "opt", taps: [{ key: "tab", win: "tm1" }] },
    /* 7. Applications: ⌘Tab two along to Safari, ⌘` a lap and one more
       to its first window. The desktop is exactly as it began. */
    { hold: "cmd", taps: [{ key: "tab", app: "safari" }, { key: "tick", win: "sa1", min: 4 }] },
  ];
  /* The same demo without Crossway, in what the system has: Command-Tab
     lands on an app's front window, and Command-backtick raises the
     front app's next window at once, with no session to read, so those
     targets name the window that must be IN FRONT afterwards. One key
     per scene: the system's switcher has no strip for ` to descend into,
     so a ` under a held ⌘Tab does nothing there. The same shape as
     Crossway's: Tab a few times, then ` a few times.
     Twelve scenes that close the loop, checked by walking them: the
     system's ` ping-pongs an app's two most recent windows, so the
     raises are tm1, tm2, sa1, sa2, sa1, tm2, tm1, sa1, sa1 (after a
     ping-pong), fd1, tm1, sa1, and the last raise of each of the five
     leaves sa1, tm1, fd1, sa2, tm2: the opening stack. It opens on
     Terminal after a lap of the row where Crossway's loop opens on
     Terminal's strip, so a flip of the switch between scenes can be
     seen to start the other loop. */
  var DEMO_SCENES_NATIVE = [
    { hold: "cmd", taps: [{ key: "tab", app: "terminal", min: 4 }] },
    { hold: "cmd", taps: [{ key: "tick", front: "tm2", min: 3 }] },
    { hold: "cmd", taps: [{ key: "tab", app: "safari", min: 4 }] },
    { hold: "cmd", taps: [{ key: "tick", front: "sa2", min: 3 }] },
    { hold: "cmd", taps: [{ key: "tick", front: "sa1", min: 3 }] },
    { hold: "cmd", taps: [{ key: "tab", app: "terminal", min: 4 }] },
    { hold: "cmd", taps: [{ key: "tick", front: "tm1", min: 3 }] },
    { hold: "cmd", taps: [{ key: "tab", app: "safari", min: 4 }] },
    { hold: "cmd", taps: [{ key: "tick", front: "sa1", min: 4 }] },
    { hold: "cmd", taps: [{ key: "tab", app: "finder" }] },
    { hold: "cmd", taps: [{ key: "tab", app: "terminal" }] },
    { hold: "cmd", taps: [{ key: "tab", app: "safari" }] },
  ];
  /* A visitor's pace, in ms, and an unhurried one: the modifier goes
     down and is seen down before the first tap, the taps come at a
     stroll (each well past the preview delay, so every strip is seen to
     bloom) and a little unevenly, the last selection is looked at, and
     the modifier goes up; then a real rest before the next scene. Half
     these values reads as jarring; a test keeps the floors.

     The jitter scales with the beats, so the whole cadence stretches
     evenly and the hand still does not tap on a metronome. The scene a
     visitor arrives in the middle of is the one they have to read, and
     a hurried pace is over before they have found the keys. */
  /* `first` is the wait from the demo coming into view to the modifier
     going down; with `hold` and SHOW_DELAY it puts Crossway's switcher
     on the screen 0.7 s after the visitor can see the demo, about a
     second after the page opens. `rest` is
     the pause after a scene commits before the next modifier goes down,
     so close-to-open is rest + hold + SHOW_DELAY, 1.5 s: the pause
     between one switcher closing and the next opening is as much a part
     of the lesson as the taps. The taps and the settle carry the
     teaching cadence — those are the parts a visitor is meant to
     follow. */
  var DEMO_PACE = { first: 0, hold: 600, tap: 1440, jitter: 264, settle: 1920, rest: 800 };
  /* No scene needs more taps than this; a target that never comes
     (a rearranged desktop) is given up on rather than tapped forever. */
  var DEMO_MAX_TAPS = 16;
  /* How long the demo waits after the visitor's last click on the
     screen before it carries on: two seconds (it was six until
     2026-10-02), so a visitor who clicks around is never long without
     the demo, and one who wants the screen for longer turns Mode to
     Interactive, which stops it outright. A press still held keeps it
     waiting, however long. */
  var DEMO_REST = 2000;

  function createAutopilot(o) {
    o = o || {};
    var keys = o.keys, controller = o.controller;
    var scenes = o.scenes || DEMO_SCENES, nativeScenes = o.nativeScenes || DEMO_SCENES_NATIVE;
    var pace = o.pace || DEMO_PACE;
    var later = o.setTimeout || function (fn, ms) { return setTimeout(fn, ms); };
    var cancel = o.clearTimeout || function (h) { clearTimeout(h); };
    var paused = o.paused || function () { return false; };
    var random = o.random || Math.random;
    var running = false, handle = null, scene = 0, step = 0, taps = 0, loops = 0;
    var started = false; /* a tap of this scene has landed, so its modifier is down */
    var world = null;   /* which switcher the last scene ran under */
    var waiting = false; /* the pending timer is a look-again while nobody can see the demo */
    var resting = false; /* waiting out the visitor's clicks on the screen (pauseFor) */
    function rest(on) { resting = on; }

    /* The scenes of the world the switch is set to. */
    function current() { return controller.state.crosswayEnabled ? scenes : nativeScenes; }

    /* A hand does not tap on a metronome. */
    function jittered(ms) { return ms + (random() * 2 - 1) * (pace.jitter || 0); }

    function onTarget(t) {
      if (t.app) { var a = controller.stage.selectedApp(); return !!a && a.id === t.app; }
      if (t.win) { var w = controller.stage.selectedWindow(); return !!w && w.id === t.win; }
      /* A raise with no session to read: the window is simply in front. */
      if (t.front) { var f = controller.state.windows[0]; return !!f && f.id === t.front; }
      return true;
    }
    function schedule(fn, ms) {
      waiting = false;
      handle = later(function () { handle = null; if (running) { fn(); } }, ms);
    }
    /* A scene begins. A demo nobody is looking at can wait: it looks
       again after a rest, and `wake` (the visibility wiring) cuts that
       short the moment the demo comes into view, so the first switcher
       is 1.5 s from THEN, not from whenever the last look was.
       NOTHING is held here: a scene that opened with a modifier already
       down would show a key held that nobody pressed. The modifiers are
       art, so a scene does what a visitor does: it clicks the box's own
       key, and that key holds the box's modifier for it. */
    /* Whether the desktop can still play a scene: its apps running, its
       windows there and within the switcher's reach. After the visitor
       has had the screen, one may have been closed, quit or minimized
       out of reach, and a scene tapping for a target that is not there
       walks the switcher sixteen times for nothing. */
    function playable(sc) {
      var st = controller.state;
      return sc.taps.every(function (t, i) {
        if (t.app) { return st.apps.some(function (a) { return a.id === t.app; }); }
        var id = t.win || t.front;
        if (!id) { return true; }
        var w = st.windows.filter(function (v) { return v.id === id; })[0];
        if (!w) { return false; }
        /* A scene that OPENS on backtick walks the front app's windows,
           so its window must be one of them. A visitor who brought
           another app forward during the rest leaves it a target the walk
           never reaches, and it would tap until it ran out of taps. */
        if (i === 0 && t.key === "tick" && (!st.apps.length || st.apps[0].id !== w.app)) { return false; }
        return !w.minimized || (!!t.win && st.crosswayEnabled && st.includeMinimized);
      });
    }
    function begin() {
      if (paused()) { schedule(begin, pace.rest); waiting = true; return; }
      /* The switch was flipped between scenes: the other world's loop,
         from its first scene, since a loop closes only when run whole. */
      var w = controller.state.crosswayEnabled;
      if (world !== null && w !== world) { scene = 0; }
      world = w;
      /* On to the next scene the desktop can play, and if it can play
         none (the visitor quit what they all name), a look again later. */
      var list = current(), tried = 0;
      while (tried < list.length && !playable(list[scene])) { scene = (scene + 1) % list.length; tried++; }
      if (tried === list.length) { schedule(begin, pace.rest * 4); return; }
      step = 0; taps = 0; started = false;
      schedule(tapNext, pace.hold);
    }
    /* One tap of the scene's current key; on to the next key once its
       named target is selected. */
    function tapNext() {
      var sc = current()[scene], t = sc ? sc.taps[step] : null;
      if (!sc) { next(); return; }
      /* The latch can be dropped under a running scene (a rebuild at
         the breakpoint, a switch flipped from the keyboard): then the
         scene is over, not sixteen taps of nothing. Only once a tap has
         landed, since the first tap is what puts the modifier down. */
      if (started && keys._held() !== sc.hold) { next(); return; }
      if (!t) { schedule(letGo, pace.settle); return; }
      /* Tapped in the scene's own BOX, so its modifier goes down for it
         exactly as a visitor's click does. A box whose modifier cannot
         be had (⌥ without Crossway) holds nothing, and the guard above
         ends the scene on the next beat. */
      keys.tap(t.key, null, sc.hold);
      if (!started && keys._held() !== sc.hold) { next(); return; }
      started = true;
      taps += 1;
      /* `min`: a target one tap away would end the walk before it was
         seen, so a scene may ask for a few taps first. */
      if ((onTarget(t) && taps >= (t.min || 1)) || taps >= DEMO_MAX_TAPS) { step += 1; taps = 0; }
      schedule(tapNext, jittered(pace.tap));
    }
    /* The modifier goes up, which commits, exactly as a visitor's does. */
    function letGo() {
      var sc = current()[scene];
      if (sc && keys._held() === sc.hold) { keys.hold(sc.hold); }
      next();
    }
    function next() {
      scene = (scene + 1) % current().length;
      if (scene === 0) { loops += 1; }
      schedule(begin, pace.rest);
    }
    function start() {
      if (running) { return; }
      running = true;
      scene = 0; world = null;
      schedule(begin, pace.first);
    }
    /* The demo has just come into view: if the autopilot was only
       looking again, begin on the first beat instead. */
    function wake() {
      if (!running || !waiting) { return; }
      if (handle !== null) { cancel(handle); handle = null; }
      schedule(begin, pace.first);
    }
    /* Stopping mid-scene abandons the session rather than committing a
       selection nobody chose, and lets the key go. */
    function stop() {
      if (!running) { return; }
      running = false;
      if (handle !== null) { cancel(handle); handle = null; }
      if (keys._held() !== null) { controller.escape(); keys.clear(); }
      rest(false);
    }
    /* The visitor is using the screen with the mouse: the demo waits
       rather than stopping, and carries on `ms` after the last press.
       The scene in play is abandoned, not committed, as a stop abandons
       it, so the visitor's press lands on a desktop at rest; when the
       wait is over that scene runs again from its start (or the next
       the desktop can play). Every press starts the wait again.

       `how.keep`: the press is on a cell of the demo's own switcher, so
       the session is left open for the visitor's click to pick it.
       `how.hold`: asked when the wait runs out; true while the visitor is
       still pressing (a long drag), and the wait starts again. */
    function pauseFor(ms, how) {
      if (!running) { return; }
      how = how || {};
      if (handle !== null) { cancel(handle); handle = null; }
      if (!how.keep && keys._held() !== null) { controller.escape(); keys.clear(); }
      rest(true);
      var over = function () {
        if (how.hold && how.hold()) { schedule(over, ms); return; }
        rest(false);
        begin();
      };
      schedule(over, ms);
    }
    return {
      start: start, stop: stop, wake: wake, pauseFor: pauseFor,
      get running() { return running; },
      get resting() { return resting; },
      get scene() { return scene; },
      get loops() { return loops; },
      get waiting() { return waiting; },
    };
  }

  /* The screen only PAUSES the automatic demo. A press on it is a
     visitor looking around, and the demo should be there when they are
     done: it waits `more.rest` ms (DEMO_REST) from their last press or
     release (autopilot.pauseFor) and then carries on. The bezel is
     deliberately not a surface here: throwing the switch or turning the
     blur wheel is watching the demo under other settings, so it plays
     on in the world the switch now names. Nothing here needs to know
     the mode: with Interactive mode on the demo is stopped, and a pause
     of a demo that is not running is nothing.

     Heard in the CAPTURE phase, on the way down, before any handler on
     the screen itself: the desktop keeps a press on a traffic light to
     itself, since a light is neither a drag nor a raise, and closing or
     minimizing takes the light away before a click can follow, so a
     listener on the way back up never heard such a press. A press
     still down holds the wait open, so a drag longer than the wait
     never has the demo start under the visitor's hand; the wait then
     counts from the release. The release is heard anywhere on the page,
     since a press begun on the screen can end off it, and a move over
     the screen with no button down ends a press whose release was lost.
     A press on a cell of the demo's own switcher keeps its session, so
     the click that follows picks it. The autopilot itself never sends
     DOM events, so every one is the visitor. */
  function wireDemoPause(surfaces, autopilot, more) {
    more = more || {};
    var restFor = more.rest || DEMO_REST;
    var down = false;
    var stillPressing = function () { return down; };
    function pause(e) {
      if (e && e.type === "pointerdown") { down = true; }
      if (autopilot && autopilot.running && autopilot.pauseFor) {
        autopilot.pauseFor(restFor, { hold: stillPressing, keep: !!cellOf(e && e.target, null) });
      }
    }
    function released(e) {
      if (!down) { return; }
      if (e && e.type === "pointermove" && e.buttons) { return; }
      down = false;
      pause(e);
    }
    var wired = 0;
    (surfaces || []).forEach(function (el) {
      if (!el || !el.addEventListener) { return; }
      wired++;
      el.addEventListener("pointerdown", pause, true);
      el.addEventListener("pointermove", released, true);
      el.addEventListener("click", pause, true);
      el.addEventListener("keydown", pause, true);
    });
    /* The release, from anywhere on the page. The document hears it on
       the way down before any surface can, so the surfaces need no
       release of their own. */
    if (wired && typeof document !== "undefined" && document.addEventListener) {
      document.addEventListener("pointerup", released, true);
      document.addEventListener("pointercancel", released, true);
    }
    return { _wired: wired > 0 };
  }

  /* The demo's own switcher, put away with the demo. Interactive mode
     turned on mid-scene stops the autopilot, which abandons the scene's
     session, and on its own the switcher would leave in one frame while
     the blur behind it fades: a cut at the very instant the stage starts
     to move. So a copy of whatever is open (the pane or the exposé) is
     left where it stood and faded with the blur, over the blur's own
     160ms, then removed.

     The copy is only a picture: no ids, hidden from assistive technology,
     inert, and never `is-open`, so nothing that reads the screen finds it.
     Everything else it needs is its class's (`.cw-ghost` in style.css):
     it is shown as the open pane is, out of the pointer's way, without
     the pane's own frost (the blur behind it is going at the same time,
     so the eye cannot tell, and a second backdrop blur in the frames
     where the stage starts to move cost six or seven late frames under
     software raster), and with nothing inside it allowed to animate,
     since the monitor it stands on may be resizing under it. Nothing is
     measured here: the pane is open, so it is showing. It is laid BEFORE
     the real one, so a switcher the visitor opens within those 160ms
     draws over it. Without Web Animations, or when the visitor has asked
     for less motion (the blur does not fade then either), there is no
     copy and the switcher simply goes, as it always has. The 160ms and
     its curve are the blur's own (.cw-backdrop's transition). */
  var PUT_AWAY_MS = 160;
  function fadeAway(panes) {
    if (typeof window === "undefined") { return; }
    if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) { return; }
    panes.forEach(function (pane) {
      if (!pane || !pane.parentNode || !pane.classList.contains("is-open")) { return; }
      if (typeof pane.animate !== "function") { return; }
      var ghost = pane.cloneNode(true);
      ghost.classList.remove("is-open");
      ghost.classList.add("cw-ghost");
      ghost.removeAttribute("id");
      ghost.querySelectorAll("[id]").forEach(function (el) { el.removeAttribute("id"); });
      ghost.setAttribute("aria-hidden", "true");
      ghost.inert = true;
      pane.parentNode.insertBefore(ghost, pane);
      var gone = function () { ghost.remove(); };
      ghost.animate([{ opacity: 1 }, { opacity: 0 }], { duration: PUT_AWAY_MS, easing: "ease", fill: "forwards" })
        .finished.then(gone, gone);
    });
  }

  /* Interactive mode: ONE checkbox (the latching button on the display's
     tray), and the demo is one of its two states. Off, which is how the
     page opens, the automatic demo plays on a monitor as wide as the
     stage allows, and the keys are put away. On, the demo stops (its
     scene is abandoned, its key let go, nothing committed), the keys come
     out beside the monitor, and the screen and the keys are the
     visitor's. Off again, a key the visitor still holds is let go, which
     commits their selection as letting go always has, and the demo plays
     again from its first scene.

     The state is the checkbox's; the stage only wears it
     (`is-interactive`, which drives the layout and its animation), and
     the keys window is `inert` whenever it is put away. That is set here,
     in the change itself, not at the end of an animation: the window is
     still on screen while it slides back behind the display (or rolls up
     under it where the stage stacks), and the demo has already started,
     so a press that reached a key then would tap into the demo's world. */
  function wireInteractive(toggle, autopilot, o) {
    if (!toggle || !toggle.addEventListener || !autopilot) { return { _wired: false }; }
    o = o || {};
    function sync() {
      var on = !!toggle.checked;
      if (o.host && o.host.classList) { o.host.classList.toggle("is-interactive", on); }
      if (o.keysWindow) { o.keysWindow.inert = !on; }
      if (on) {
        /* Before the stop closes the demo's switcher: see fadeAway. */
        if (autopilot.running && o.putAway) { o.putAway(); }
        autopilot.stop();
      } else if (!autopilot.running) {
        /* Only on a real change: a demo already playing holds its own
           key, and letting that go would commit a selection nobody
           chose. */
        if (o.keys) { o.keys.clear(); }
        autopilot.start();
      }
      if (o.onChange) { o.onChange(on); }
    }
    toggle.addEventListener("change", sync);
    sync();
    /* The layout animates from here on, not before: a state the browser
       restored at load is simply drawn. A frame later, so the first sync
       has painted. */
    if (o.host && o.host.classList) {
      var ready = function () { o.host.classList.add("is-ready"); };
      if (typeof requestAnimationFrame === "function") { requestAnimationFrame(function () { requestAnimationFrame(ready); }); }
      else { ready(); }
    }
    return { _wired: true, sync: sync, get on() { return !!toggle.checked; } };
  }

  /* ====================================================================
     MOUNTING

     The phone gets FEWER things, not smaller ones. A 3x3 exposé of
     titled thumbnails inside a drawn screen at ~296px is a smudge, so
     below the breakpoint the demo runs on the compact fixture set: three
     apps, five windows, same reducer, same renderer. That is why the
     fixtures are data rather than code.

     Rebuilt when the breakpoint is crossed, because a visitor who
     rotates a phone should get the set that fits, not the one they
     happened to load with.
     ==================================================================== */
  var NARROW = "(max-width: 700px)";

  function pickFixtures() {
    var narrow = typeof window !== "undefined" && window.matchMedia
      && window.matchMedia(NARROW).matches;
    return narrow ? compactFixtures() : defaultFixtures();
  }

  function mountHero(opts) {
    var current = null;

    /* The DOM is wired ONCE, against this stand-in, and the engine is
       swapped underneath it at the breakpoint. Wiring per build would
       stack a second set of listeners on every key and control each
       time the breakpoint is crossed, so a tap would move the selection
       twice, and a Native choice on the switch would be thrown away by
       a fresh engine starting in Crossway. */
    var proxy = {
      get state() { return current.controller.state; },
      get stage() { return current.controller.stage; },
      press: function (shortcut, o) { return current.controller.press(shortcut, o); },
      release: function () { return current.controller.release(); },
      escape: function () { return current.controller.escape(); },
      setCrosswayEnabled: function (on) { return current.controller.setCrosswayEnabled(on); },
      setIncludeMinimized: function (on) { return current.controller.setIncludeMinimized(on); },
    };

    /* The film, read out of the retro template once; every engine built
       here shows it on the same projector, so a rebuild at the
       breakpoint changes the screens and not the frame. */
    var projector = opts.projector || createProjector(collectReels(opts.reels || null));

    function build() {
      var c = createController({
        root: opts.root,
        status: opts.status,
        fixtures: pickFixtures(),
        projector: projector,
        /* The automatic demo is the page's default, and it steps
           every second and a half: a polite region narrating each step
           would talk over everything a screen reader does on the page.
           It speaks for the visitor, and for the demo not at all. */
        quiet: function () { return !!(autopilot && autopilot.running && !autopilot.resting); },
      });
      /* The screen is rebuilt, so its surfaces are new elements, and are
         what is wired per build. Every mouse verb that ends a session
         tells the keypad to let go of its latch. */
      var dropLatch = function () { if (keys) { keys.clear(); } };
      wireDesktop(c.renderer.desktop, c, dropLatch);
      wireMenubar({ button: c.renderer.menu.button, quit: c.renderer.menu.quit, screen: c.renderer.screen }, c, dropLatch);
      wireDock(c.renderer.dock, c, dropLatch);
      wirePane({ screen: c.renderer.screen, panel: c.renderer.panel, grid: c.renderer.grid }, c, dropLatch);
      c.draw();
      return { controller: c };
    }

    var keys = null;
    current = build();
    keys = wireKeys(opts.controls, proxy);
    var options = wireOptions(opts.settings || opts.controls, proxy, opts.root,
      function () { if (keys) { keys.clear(); } });
    /* The stage wears the mode, so the drawing around the screen can
       answer it: the display's power light is lit with Crossway and
       dark without. */
    var stageEl = opts.stage || opts.settings || null;
    function markMode(crossway) {
      if (stageEl && stageEl.classList) { stageEl.classList.toggle("is-native", !crossway); }
    }
    var toggle = wireToggle(opts.toggle, proxy, function (crossway) {
      options.sync();
      markMode(crossway);
      /* A session open on a shortcut the other mode does not have must not
         survive the flip, so it is abandoned rather than committed. */
      keys.clear();
    });

    /* What the visitor has set, read back off the controls and put into
       a fresh engine: the switch's checked side and the minimized box.
       The blur needs nothing: its step is marked on the screen element,
       which the rebuild keeps. The latch is dropped: the new engine has
       no session for it to hold. */
    function restore() {
      var cells = toggle.cells || [];
      var native = cells.some(function (cell) {
        return cell.getAttribute("data-mode") === "native" && cell.getAttribute("aria-checked") === "true";
      });
      if (native) { current.controller.setCrosswayEnabled(false); }
      markMode(!native);
      (options.boxes || []).forEach(function (b) {
        if (b.getAttribute("data-option") === "include-minimized") {
          current.controller.setIncludeMinimized(!!b.checked);
        }
      });
      options.sync();
      keys.clear();
    }

    function rebuild() {
      current = build();
      restore();
    }

    /* Whether anyone can see the demo: scrolled away or in a hidden tab,
       the film stands on its frame and the autopilot waits. The film also
       stands still for good when the visitor has asked for less motion,
       as the retro figures do. */
    var reduced = typeof window !== "undefined" && !!window.matchMedia
      && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    var onScreen = true;
    function hidden() { return typeof document !== "undefined" && !!document.hidden; }
    var filmRuns = !reduced && projector.reels.length > 0;
    var autopilot = null;
    function attend() {
      var visible = onScreen && !hidden();
      if (filmRuns) { if (visible) { projector.start(); } else { projector.stop(); } }
      if (visible && autopilot && autopilot.wake) { autopilot.wake(); }
    }
    if (typeof IntersectionObserver !== "undefined" && opts.root) {
      new IntersectionObserver(function (entries) {
        onScreen = !!entries[0].isIntersecting;
        attend();
      }).observe(opts.root);
    }
    if (typeof document !== "undefined" && document.addEventListener) {
      document.addEventListener("visibilitychange", attend);
    }
    attend();

    /* The automatic demo: the autopilot on the same keys a visitor
       uses. Interactive mode runs it (off plays, on stops), and a press
       on the screen makes it wait. Without that checkbox nothing plays
       it. */
    autopilot = opts.autopilot || createAutopilot({
      keys: keys,
      controller: proxy,
      paused: function () { return !onScreen || hidden(); },
    });
    wireDemoPause([opts.root], autopilot);
    var interactive = wireInteractive(opts.interactive, autopilot, {
      host: stageEl,
      keysWindow: opts.controls,
      keys: keys,
      putAway: function () {
        var r = current.controller.renderer;
        fadeAway([r.panel, r.grid]);
      },
      onChange: opts.onInteractive,
    });

    /* The clock is read every 20 seconds, so it turns within 20 seconds
       of the visitor's own, and written only when the minute (or the
       day) has changed, so it is one write a minute; it touches nothing
       else, since a full redraw would fight the session the visitor is
       in the middle of. */
    if (typeof setInterval === "function") {
      var ticking = setInterval(function () {
        var c = current && current.controller;
        if (c && c.renderer && c.renderer.clock) {
          setText(c.renderer.clock, clockText());
          if (c.renderer.date) { setText(c.renderer.date, dateText()); }
        }
      }, 20000);
      /* Under node the interval would hold the process open. */
      if (ticking && typeof ticking.unref === "function") { ticking.unref(); }
    }

    if (typeof window !== "undefined" && window.matchMedia) {
      window.matchMedia(NARROW).addEventListener("change", rebuild);
    }

    return {
      get controller() { return current.controller; },
      keys: keys,
      rebuild: rebuild,
      projector: projector,
      autopilot: autopilot,
      interactive: interactive,
    };
  }

  var CrosswayStage = {
    SKETCH: SKETCH,
    MODE: MODE,
    PANE_PHASE: PANE_PHASE,
    SHOW_DELAY: SHOW_DELAY,
    PREVIEW_DELAY: PREVIEW_DELAY,
    DOCK: DOCK,
    FRESH: FRESH,
    defaultFixtures: defaultFixtures,
    compactFixtures: compactFixtures,
    createStage: createStage,
    createRenderer: createRenderer,
    createProjector: createProjector,
    collectReels: collectReels,
    REEL_BOX: REEL_BOX,
    REEL_DWELL: REEL_DWELL,
    clockText: clockText,
    dateText: dateText,
    createController: createController,
    mountHero: mountHero,
    pickFixtures: pickFixtures,
    describeState: describeState,
    wireKeys: wireKeys,
    wireOptions: wireOptions,
    wireDesktop: wireDesktop,
    wireInteractive: wireInteractive,
    DEMO_REST: DEMO_REST,
    wireMenubar: wireMenubar,
    wireDock: wireDock,
    wirePane: wirePane,
    wireToggle: wireToggle,
    wireDemoPause: wireDemoPause,
    createAutopilot: createAutopilot,
    BLUR_NAMES: BLUR_NAMES,
    DEMO_SCENES: DEMO_SCENES,
    DEMO_SCENES_NATIVE: DEMO_SCENES_NATIVE,
    DEMO_PACE: DEMO_PACE,
    LET_GO_MS: LET_GO_MS,
    TILE_ASPECT_MIN: TILE_ASPECT_MIN,
    TILE_ASPECT_MAX: TILE_ASPECT_MAX,
    _tileAspect: tileAspect,
    _gridRows: gridRows,
    TILE_ASPECT: TILE_ASPECT,
    DESKTOP_ASPECT: DESKTOP_ASPECT,
    MIN_WIN: MIN_WIN,
    GRIP: GRIP,
    _edgeAt: edgeAt,
    _edgeFor: edgeFor,
    _floorFor: floorFor,
    STRIKE_MS: STRIKE_MS,
    RESTRIKE_MS: RESTRIKE_MS,
    /* exposed for tests */
    _nextIndex: nextIndex,
    _initialIndex: initialIndex,
    _fadeAway: fadeAway,
    PUT_AWAY_MS: PUT_AWAY_MS,
  };

  /* Browser gets a namespace; the test runner gets an export. One line,
     no build step, and the browser path is untouched. */
  if (typeof module !== "undefined" && module.exports) {
    module.exports = CrosswayStage;
  } else {
    root.CrosswayStage = CrosswayStage;
  }
})(typeof globalThis !== "undefined" ? globalThis : this);
