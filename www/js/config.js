// Address of the AR Arenas server, for example 'https://api.example.com'. Empty: everything stays on this phone and nothing is for sale.
// This file is public. Never put a key or a password here.
// The version of the game, one higher with every release, and the oldest one that still plays well with it. Older ones are asked to update.
export const APP = 33, OLDEST = 33;
// Where this copy came from: 'apk' (from the website) or 'play' (Google Play, set by the build). A copy from Google Play may only be updated there.
export const CHANNEL = 'apk';
export const SERVER = 'https://ararena.duckdns.org:8500';
// The relay for matches between mobile networks, set up with server/relay-setup.sh, which prints this line. Its name and word are public on purpose: they only allow passing on game traffic, within limits.
export const RELAY = { urls: ['turn:ararena.duckdns.org:3478?transport=udp', 'turn:ararena.duckdns.org:3478?transport=tcp'], username: 'ararena', credential: '1e41bd834843fc4ed1b0755bfd7be8b1' };
