# Third-party libraries

These files are copied unchanged (apart from one import path in hooks.mjs) so the site needs no build step or npm install.

| File | Library | Version | License |
|---|---|---|---|
| preact.mjs, hooks.mjs | [Preact](https://github.com/preactjs/preact) | 10.29.8 | MIT, Copyright (c) 2015-present Jason Miller |
| htm.mjs | [htm](https://github.com/developit/htm) | 3.1.1 | Apache-2.0 |
| uqr.mjs | [uqr](https://github.com/unjs/uqr) | 0.1.3 | MIT, Copyright (c) Project Nayuki; Copyright (c) 2023 Anthony Fu |

Firebase is loaded from Google's CDN (www.gstatic.com) at run time, only when a database is configured in js/config.js.
