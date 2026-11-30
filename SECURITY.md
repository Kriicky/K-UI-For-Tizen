# Security Policy

## Supported versions

| Version | Supported |
|---|---|
| 1.0.x | Yes |
| < 1.0 (web concept) | No |

## Reporting a vulnerability

Please **don't open a public issue** for security problems. Report them
privately instead: **Security → Report a vulnerability** in this repository.
That sends a private advisory that only the maintainer can see.

Please include:

- what the issue is and what an attacker could do with it,
- steps to reproduce (TV model, Tizen version, K-UI version),
- any proof of concept or logs. The red-button readout is useful.

You'll get a reply as soon as possible. Once a fix is ready, it will be
released and credited to you, unless you'd rather stay anonymous.

## Scope

K-UI is a launcher web app that runs on your own TV. Useful context:

- It makes network requests only to **Open-Meteo** (weather and city search)
  and **BigDataCloud** (place names). It sends only coordinates or the city
  name you typed. There are no accounts, analytics or tracking.
- Settings, your home layout and cached weather are stored locally on the TV
  (`localStorage`) and never leave it.
- It requests only public Tizen privileges (`application.launch`,
  `tv.window`, `tv.inputdevice`, `internet`).

In scope: anything that lets a web page, network attacker or another app run
code in K-UI, read its stored data, or abuse its privileges.

Out of scope: problems in Samsung's firmware, in Tizen itself, or in apps
that K-UI launches.
