# Contributing

When it comes to open source, there are different ways you can contribute, all of which are valuable. Here's few guidelines that should help you as you prepare your contribution.

## Table of Contents

- [Initial Steps](#initial-steps)
- [Development](#development)
  - [Commands](#commands)
  - [Trying your changes](#trying-your-changes)
- [Submitting a Pull Request](#submitting-a-pull-request)
- [Extra Notes](#extra-notes)

## Initial Steps

Before you start working on a contribution, please check the issues page. It's possible someone else is already working on something similar, or perhaps there is a reason that feature isn't implemented. The maintainers will point you in the right direction.

> If you still have questions, please check [the Discord](https://discord.gg/tdYzfDbSSW)

## Development

The following steps will get you setup to contribute changes to this repo:

- Fork the repo
- Clone your forked repository: `git clone git@github.com:{your_username}/ec-browser-extension.git`
- Enter the ec-browser-extension directory: `cd ec-browser-extension`
- Create a new branch off the `master` branch: `git checkout -b your-feature-name`
- Install dependencies `pnpm install`
- Open the code in your preferred IDE and contribute your changes

> It is recommended take a look at the [Commands](#commands) and [Extra Notes](#extra-notes) sections before starting.

### Commands

`pnpm install`

- Installs all dependencies

`pnpm build`

- Builds the Chrome and Firefox extensions. The unpacked extensions can be found at `dist/chrome` and `dist/firefox`, and the store packages at `dist/*.zip`

### Trying your changes

- **Chrome / Chromium:** open `chrome://extensions`, enable _Developer mode_, click _Load unpacked_ and select `dist/chrome`. After a rebuild, click the reload icon on the extension's card.
- **Firefox:** open `about:debugging#/runtime/this-firefox`, click _Load Temporary Add-on..._ and select `dist/firefox/manifest.json`.

## Submitting a Pull Request

- Implement your contributions (see the [Development](#development) section for more information)
- Before submitting a PR, first build the extension using `pnpm build`, load it in the browser and check every page you've contributed to. If the contribution affects the user interface, please check both the light and the dark theme.
- Go to [the comparison page](https://github.com/franciscoBSalgueiro/ec-browser-extension/compare) and select the branch you just pushed in the `compare:` dropdown
- Submit the new PR. The maintainers will follow up ASAP.

## Extra Notes

The extension is a Manifest V3 content script written in plain JavaScript, with no bundler, no framework and no runtime dependencies.

- The button should look native to the website they are injected into. Prefer reusing the site's own classes and markup instead of shipping a stylesheet. 

- Chess.com class names carry a build hash (e.g. `cc-button-component_08ae8e4`) which is read from the page at runtime, never hardcode it.

- You need [En Croissant](https://encroissant.org) installed to check that the button actually opens the game.

- Bugs are most often caused by Chess.com or Lichess changing their page markup. When reporting one, please include the URL of the page and, if you can, the HTML of the game controls where the button should appear.

- Do not change the extension version in your commits. A maintainer will do that.

