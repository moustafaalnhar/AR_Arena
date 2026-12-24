// Address of the AR Arenas server, for example 'https://api.example.com'. Empty: everything stays on this phone and nothing is for sale.
// This file is public. Never put a key or a password here.
export const SERVER = 'https://ararena.duckdns.org:8500';
// The relay for matches between mobile networks, set up with server/relay-setup.sh, which prints this line. Its name and word are public on purpose: they only allow passing on game traffic, within limits.
export const RELAY = { urls: ['turn:ararena.duckdns.org:3478?transport=udp', 'turn:ararena.duckdns.org:3478?transport=tcp'], username: 'ararena', credential: '1e41bd834843fc4ed1b0755bfd7be8b1' };
