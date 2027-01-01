/**
 * The signed-in product's icons (BRAND.md v15): a solid white glyph in a square of one colour, the way an operations
 * workspace marks each kind of thing. A kind keeps its icon and its colour on every screen, so an owner knows a
 * customer from an invoice before reading a word. The word is always beside it: the icon is never the only sign.
 *
 *   tile("customer")          -> the coloured square with its glyph (`ic-tile`, assets/owner.css)
 *   glyph("search")           -> the glyph alone, in the text's own colour
 *   kindTile(kind, name)      -> the tile of a kind of thing on the map; one only this business has takes the plain tile
 *   kindLook(kind)            -> [glyph, colour], for a drawing that is not a tile
 *   systemLine("argo")        -> one of our four systems: its mark, its name and its one job
 *   listTile(name)            -> the tile of a list Hubris built, from what its name is about
 *   BY_AI                     -> the mark beside a name the owner's own AI gave: always there, never a link (docs/build/TOGETHER.md)
 *
 * 16 by 16. Those of the shared kinds, the list, the search, the upload, the calendar and the map's own controls are from Blueprint's icon set
 * (Copyright Palantir Technologies, Apache License 2.0, https://github.com/palantir/blueprint); the rest are drawn here. Loaded by the browser,
 * so it imports nothing.
 */
export const BY_AI = `<span class="by-ai">From your AI</span>`;
const D = {
  customer: '<path d="M13.69 13.98c-.05-.24-.14-.5-.25-.76-.36-.86-1.12-1.33-2.69-2-.14-.06-.59-.25-.6-.25-.21-.09-.36-.15-.5-.22.02-.1.02-.2.03-.31 0-.04.01-.08.01-.13-.07-.06-.13-.12-.19-.19q.33-.48.54-1.05c.02-.06.02-.06.03-.1.29-.23.48-.57.59-.96.16-.33.25-.73.21-1.16-.03-.4-.16-.76-.37-1.03-.02-.53-.07-1.13-.15-1.54-.01-.06-.02-.12-.03-.19.23-.06.48-.09.72-.09.49 0 1.05.16 1.44.46.38.29.67.7.8 1.17.03.1.05.21.07.31.07.37.11.94.11 1.33v.05c.14.06.27.21.29.51.02.25-.07.45-.13.54-.05.21-.16.44-.38.48q-.03.15-.09.3c0 .01-.01.03-.01.03-.17.44-.43.83-.75 1.11v.14c.03.35-.09.59.83 1 .93.41 2.32.84 2.6 1.5.29.66.17 1.04.17 1.04h-2.3zm-1.17-.38c.37.86.22 1.36.22 1.36H.06s-.14-.5.22-1.36 2.13-1.43 3.31-1.96c1.17-.54 1.05-.86 1.09-1.3 0-.05.01-.11.01-.17-.41-.35-.75-.86-.97-1.45v-.01s-.01-.01-.01-.02c-.04-.12-.09-.26-.12-.39-.28-.05-.44-.36-.5-.64-.06-.12-.19-.39-.16-.71.04-.41.21-.6.39-.68v-.06c0-.51.05-1.26.14-1.74.02-.13.05-.27.09-.4.17-.6.54-1.13 1.02-1.51.5-.39 1.21-.6 1.84-.6s1.34.21 1.84.6c.48.38.85.91 1.02 1.52.04.13.07.27.09.4.09.48.14 1.22.14 1.73v.07c.18.08.34.27.37.67.03.32-.09.59-.16.71-.06.28-.21.58-.48.63q-.045.195-.12.39c0 .01-.01.04-.01.04-.22.58-.55 1.08-.95 1.45v.18c.04.45-.12.77 1.06 1.3s2.95 1.09 3.31 1.95"/>',
  order: '<path d="M14 10H7.72l-.33-1H13c.39 0 .72-.23.89-.56h.01l2-4h-.01c.06-.13.11-.28.11-.44 0-.55-.45-1-1-1H5.39l-.44-1.32h-.01C4.8 1.29 4.44 1 4 1H1c-.55 0-1 .45-1 1s.45 1 1 1h2.28l2.33 7H4c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2h6c0 1.1.9 2 2 2s2-.9 2-2-.9-2-2-2M6.05 5h7.33l-1 2H6.72z"/>',
  lines: '<path d="M2.76 7h1.26V0h-.94c-.04.21-.12.39-.25.54q-.195.225-.48.36c-.18.09-.39.16-.62.2s-.46.06-.71.06v.9h1.74zm-.59 7.17c.18-.12.369-.25.58-.37a11 11 0 0 0 1.24-.83c.2-.16.37-.33.52-.51.15-.19.28-.39.37-.61s.14-.47.14-.74c0-.22-.04-.45-.12-.7-.08-.26-.21-.49-.4-.69-.18-.21-.43-.39-.72-.52-.3-.14-.68-.21-1.12-.21-.41 0-.77.07-1.08.2-.32.14-.58.32-.8.56-.22.23-.38.51-.49.84-.11.32-.16.67-.16 1.05h1.19c.01-.24.03-.47.08-.67.05-.21.11-.39.21-.54.09-.15.22-.27.38-.36s.35-.13.59-.13q.39 0 .63.12c.16.08.29.18.38.3q.135.18.18.39c.03.14.05.27.05.4-.01.27-.08.5-.22.71s-.32.4-.53.57c-.22.18-.45.34-.71.49s-.51.31-.74.47q-.75.465-1.17 1.11c-.3.41-.44.91-.45 1.48h5v-1H1.43c.05-.15.14-.29.27-.43.14-.13.29-.26.47-.38M15.01 1.99h-7c-.55 0-1 .45-1 1v1c0 .55.45 1 1 1h7c.55 0 1-.45 1-1v-1c0-.55-.44-1-1-1m0 9h-7c-.55 0-1 .45-1 1v1c0 .55.45 1 1 1h7c.55 0 1-.45 1-1v-1c0-.55-.44-1-1-1"/>',
  price: '<path d="M1 3a2 2 0 0 1 2-2h4.584a2 2 0 0 1 1.414.586l5.413 5.412a2 2 0 0 1 0 2.829L9.827 14.41a2 2 0 0 1-2.829 0L1.586 8.998A2 2 0 0 1 1 7.584zm3.487-.007a1.494 1.494 0 1 0 0 2.988 1.494 1.494 0 0 0 0-2.988"/>',
  money: '<path d="M14.99 2.95h-14c-.55 0-1 .45-1 1v1h16v-1c0-.55-.45-1-1-1m-15 10c0 .55.45 1 1 1h14c.55 0 1-.45 1-1v-6h-16zm5.5-2h5c.28 0 .5.22.5.5s-.22.5-.5.5h-5c-.28 0-.5-.22-.5-.5s.23-.5.5-.5m-3 0h1c.28 0 .5.22.5.5s-.22.5-.5.5h-1c-.28 0-.5-.22-.5-.5s.23-.5.5-.5"/>',
  quote: '<path d="M3 1.5h6.5L13 5v9.5H3zM5 6.5v1.3h6V6.5zm0 2.7v1.3h6V9.2zM9 2.8v2.7h2.7z" fill-rule="evenodd"/>',
  item: '<path d="M14.194 3.54 8 7.41 1.806 3.54 7.504.283a1 1 0 0 1 .992 0zm.75.71a1 1 0 0 1 .056.33v6.84a1 1 0 0 1-.504.868L8.5 15.714V8.277zm-13.888 0L7.5 8.277v7.437l-5.996-3.426A1 1 0 0 1 1 11.42V4.58a1 1 0 0 1 .056-.33"/>',
  stock: '<path d="m.55 4.89 7 3c.14.07.29.11.45.11s.31-.04.45-.11l7-3a.998.998 0 0 0-.06-1.81L8.4.08a1 1 0 0 0-.79 0l-6.99 3a.992.992 0 0 0-.07 1.81M15 11c-.16 0-.31.04-.45.11L8 14l-6.55-2.9c-.14-.06-.29-.1-.45-.1-.55 0-1 .45-1 1 0 .39.23.73.55.89l7 3c.14.07.29.11.45.11s.31-.04.45-.11l7-3c.32-.16.55-.5.55-.89 0-.55-.45-1-1-1m0-4c-.16 0-.31.04-.45.11L8 10 1.45 7.11A1 1 0 0 0 1 7c-.55 0-1 .45-1 1 0 .39.23.73.55.89l7 3c.14.07.29.11.45.11s.31-.04.45-.11l7-3c.32-.16.55-.5.55-.89 0-.55-.45-1-1-1"/>',
  supplier: '<path d="M12.5 0a.5.5 0 0 1 .5.5V9a1 1 0 0 1 1 1v2h.5a.5.5 0 0 1 .5.5v1a.5.5 0 0 1-.5.5H13v1a1 1 0 0 1-2 0v-1H5v1a1 1 0 0 1-2 0v-1H1.5a.5.5 0 0 1-.5-.5v-1a.5.5 0 0 1 .5-.5H2v-2a1 1 0 0 1 1-1V.5a.5.5 0 0 1 1 0V3a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2V.5a.5.5 0 0 1 .5-.5M9 8H7a1 1 0 0 0-1 1v2a1 1 0 0 0 1 1h2a1 1 0 0 0 1-1V9a1 1 0 0 0-1-1m3.5 3h-1a.5.5 0 1 0 0 1h1a.5.5 0 1 0 0-1m-8 0h-1a.5.5 0 1 0 0 1h1a.5.5 0 1 0 0-1M9 9a.5.5 0 0 1 .5.5v1l-.008.09A.5.5 0 0 1 9 11H7l-.09-.008a.5.5 0 0 1-.41-.492v-1l.008-.09A.5.5 0 0 1 7 9Zm2-5H5v2h6z"/>',
  bill: '<path d="M9 0H3c-.55 0-1 .45-1 1v14c0 .55.45 1 1 1h10c.55 0 1-.45 1-1V5zm3 14H4V2h4v4h4z"/>',
  purchase: '<path d="M11 2c0-.55-.45-1-1-1h.22C9.88.4 9.24 0 8.5 0S7.12.4 6.78 1H7c-.55 0-1 .45-1 1v1h5zm2 0h-1v2H5V2H4c-.55 0-1 .45-1 1v12c0 .55.45 1 1 1h9c.55 0 1-.45 1-1V3c0-.55-.45-1-1-1"/>',
  job: '<path d="M14.3 4.3a4 4 0 0 1-5.5 4.3l-5 5.2a1.5 1.5 0 0 1-2.2-2.2l5.3-5A4 4 0 0 1 11.2 1.3L9 3.7l.6 2.2 2.3.6z"/>',
  material: '<path d="M8 1.5l6.5 3.3L8 8 1.5 4.8zM3.2 7.1L8 9.5l4.8-2.4 1.7.9L8 11.3 1.5 8zM3.2 10.3L8 12.7l4.8-2.4 1.7.9L8 14.5l-6.5-3.3z"/>',
  list: '<path d="M15 1H1c-.6 0-1 .5-1 1v12c0 .6.4 1 1 1h14c.6 0 1-.4 1-1V2c0-.5-.4-1-1-1M6 13H2v-2h4zm0-3H2V8h4zm0-3H2V5h4zm8 6H7v-2h7zm0-3H7V8h7zm0-3H7V5h7z"/>',
  clock: '<path d="M8 1.2a6.8 6.8 0 1 0 0 13.6A6.8 6.8 0 0 0 8 1.2zm-.8 2.9h1.6v3.5l2.6 1.5-.8 1.4-3.4-2z" fill-rule="evenodd"/>',
  alert: '<path d="M8 1.2l7.2 13H.8zM7.2 5.7v4.2h1.6V5.7zm0 5.3v1.6h1.6V11z" fill-rule="evenodd"/>',
  calendar: '<path d="M11 3c.6 0 1-.5 1-1V1c0-.6-.4-1-1-1s-1 .4-1 1v1c0 .5.4 1 1 1m3-2h-1v1c0 1.1-.9 2-2 2s-2-.9-2-2V1H6v1c0 1.1-.9 2-2 2s-2-.9-2-2V1H1c-.6 0-1 .5-1 1v12c0 .6.4 1 1 1h13c.6 0 1-.4 1-1V2c0-.6-.5-1-1-1M5 13H2v-3h3zm0-4H2V6h3zm4 4H6v-3h3zm0-4H6V6h3zm4 4h-3v-3h3zm0-4h-3V6h3zM4 3c.6 0 1-.5 1-1V1c0-.6-.4-1-1-1S3 .4 3 1v1c0 .5.4 1 1 1"/>',
  up: '<path d="M1.5 12.3l4.3-4.6 2.6 2.5 3.7-4.1-1.8-1.7h5v5l-1.7-1.7-5.1 5.6-2.7-2.6-3.2 3.3z"/>',
  star: '<path d="M8 1l2.1 4.5 4.9.6-3.6 3.4.9 4.9L8 12l-4.3 2.4.9-4.9L1 6.1l4.9-.6z"/>',
  words: '<path d="M1.5 2.5h13v9H8l-3.5 3v-3h-3zM4 5v1.3h8V5zm0 2.6v1.3h5V7.6z" fill-rule="evenodd"/>',
  edit: '<path d="M11.3 1.5l3.2 3.2-1.6 1.6-3.2-3.2zM8.8 4L12 7.2l-6.7 6.7-3.8.6.6-3.8z"/>',
  join: '<path d="M5.5 3.5a4.5 4.5 0 1 0 2.5 8.2 4.5 4.5 0 1 0 0-7.4 4.5 4.5 0 0 0-2.5-.8zM8 6a3 3 0 0 1 0 4 3 3 0 0 1 0-4z" fill-rule="evenodd"/>',
  file: '<path d="M3 1.5h5.5V6H13v8.5H3zM9.7 1.5L13 4.8H9.7z"/>',
  map: '<path d="M6 1.5h4v4H8.7v1.7H13v3.3h1.5v4h-4v-4h1.2v-2H4.3v2h1.2v4h-4v-4H3V7.2h4.3V5.5H6z"/>',
  search: '<path d="m15.55 13.43-2.67-2.68a6.94 6.94 0 0 0 1.11-3.76c0-3.87-3.13-7-7-7s-7 3.13-7 7 3.13 7 7 7c1.39 0 2.68-.42 3.76-1.11l2.68 2.67a1.498 1.498 0 1 0 2.12-2.12m-8.56-1.44c-2.76 0-5-2.24-5-5s2.24-5 5-5 5 2.24 5 5-2.24 5-5 5"/>',
  right: '<path d="M5.5 2.5L11 8l-5.5 5.5-1.2-1.2L8.6 8 4.3 3.7z"/>',
  upload: '<path d="M7.29 11.71c.18.18.43.29.71.29s.53-.11.71-.29l4-4a1.003 1.003 0 0 0-1.42-1.42L9 8.59V1c0-.55-.45-1-1-1S7 .45 7 1v7.59l-2.29-2.3a1.003 1.003 0 0 0-1.42 1.42zM15 11c-.55 0-1 .45-1 1v2H2v-2c0-.55-.45-1-1-1s-1 .45-1 1v3c0 .55.45 1 1 1h14c.55 0 1-.45 1-1v-3c0-.55-.45-1-1-1"/>',
  thing: '<path d="M2 2h5v5H2zm7 0h5v5H9zM2 9h5v5H2zm7 0h5v5H9z"/>',
  key: '<path d="M5 4a4 4 0 1 0 3.7 5.5H10V11h2V9.5h1V12h2V7H8.7A4 4 0 0 0 5 4zm0 2.5a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3z" fill-rule="evenodd"/>',
  build: '<path d="M1.5 9h6v5.5h-6zm7 0h6v5.5h-6zM5 2.5h6V8H5z"/>',
  check: '<path d="M8 1l6 2.2v4.3c0 3.6-2.4 6.2-6 7.5-3.6-1.3-6-3.9-6-7.5V3.2zM7.2 11l4.3-4.4-1.2-1.2-3.1 3.2-1.5-1.5-1.2 1.2z" fill-rule="evenodd"/>',
  both: '<path d="m15.7 7.3-4-4c-.2-.2-.4-.3-.7-.3-.6 0-1 .5-1 1 0 .3.1.5.3.7L12.6 7H3.4l2.3-2.3c.2-.2.3-.4.3-.7 0-.5-.4-1-1-1-.3 0-.5.1-.7.3l-4 4c-.2.2-.3.4-.3.7s.1.5.3.7l4 4c.2.2.4.3.7.3.6 0 1-.4 1-1 0-.3-.1-.5-.3-.7L3.4 9h9.2l-2.3 2.3c-.2.2-.3.4-.3.7 0 .6.4 1 1 1 .3 0 .5-.1.7-.3l4-4c.2-.2.3-.4.3-.7s-.1-.5-.3-.7"/>',
  zoom_in: '<path d="M7.99 5.99v-2c0-.55-.45-1-1-1s-1 .45-1 1v2h-2c-.55 0-1 .45-1 1s.45 1 1 1h2v2c0 .55.45 1 1 1s1-.45 1-1v-2h2c.55 0 1-.45 1-1s-.45-1-1-1zm7.56 7.44-2.67-2.68a6.94 6.94 0 0 0 1.11-3.76c0-3.87-3.13-7-7-7s-7 3.13-7 7 3.13 7 7 7c1.39 0 2.68-.42 3.76-1.11l2.68 2.67a1.498 1.498 0 1 0 2.12-2.12m-8.56-1.44c-2.76 0-5-2.24-5-5s2.24-5 5-5 5 2.24 5 5-2.24 5-5 5"/>',
  zoom_out: '<path d="M3.99 5.99c-.55 0-1 .45-1 1s.45 1 1 1h6c.55 0 1-.45 1-1s-.45-1-1-1zm11.56 7.44-2.67-2.68a6.94 6.94 0 0 0 1.11-3.76c0-3.87-3.13-7-7-7s-7 3.13-7 7 3.13 7 7 7c1.39 0 2.68-.42 3.76-1.11l2.68 2.67a1.498 1.498 0 1 0 2.12-2.12m-8.56-1.44c-2.76 0-5-2.24-5-5s2.24-5 5-5 5 2.24 5 5-2.24 5-5 5"/>',
  fit: '<path d="M11 10a1.003 1.003 0 0 0 1.71.71l2-2c.18-.18.29-.43.29-.71s-.11-.53-.29-.71l-2-2a1.003 1.003 0 0 0-1.42 1.42L12.59 8 11.3 9.29c-.19.18-.3.43-.3.71M1 5c.55 0 1-.45 1-1V2h2c.55 0 1-.45 1-1s-.45-1-1-1H1C.45 0 0 .45 0 1v3c0 .55.45 1 1 1m4 1a1.003 1.003 0 0 0-1.71-.71l-2 2C1.11 7.47 1 7.72 1 8s.11.53.29.71l2 2a1.003 1.003 0 0 0 1.42-1.42L3.41 8 4.7 6.71c.19-.18.3-.43.3-.71m1-1c.28 0 .53-.11.71-.29L8 3.41 9.29 4.7c.18.19.43.3.71.3a1.003 1.003 0 0 0 .71-1.71l-2-2C8.53 1.11 8.28 1 8 1s-.53.11-.71.29l-2 2A1.003 1.003 0 0 0 6 5m9 6c-.55 0-1 .45-1 1v2h-2c-.55 0-1 .45-1 1s.45 1 1 1h3c.55 0 1-.45 1-1v-3c0-.55-.45-1-1-1m0-11h-3c-.55 0-1 .45-1 1s.45 1 1 1h2v2c0 .55.45 1 1 1s1-.45 1-1V1c0-.55-.45-1-1-1M4 14H2v-2c0-.55-.45-1-1-1s-1 .45-1 1v3c0 .55.45 1 1 1h3c.55 0 1-.45 1-1s-.45-1-1-1m6-3c-.28 0-.53.11-.71.29L8 12.59 6.71 11.3A.97.97 0 0 0 6 11a1.003 1.003 0 0 0-.71 1.71l2 2c.18.18.43.29.71.29s.53-.11.71-.29l2-2A1.003 1.003 0 0 0 10 11"/>',
  number: '<path d="M2.79 4.61c-.13.17-.29.3-.48.41-.18.11-.39.18-.62.23-.23.04-.46.07-.71.07v1.03h1.74V12h1.26V4h-.94c-.04.23-.12.44-.25.61m4.37 5.31c.18-.14.37-.28.58-.42l.63-.45c.21-.16.41-.33.61-.51s.37-.38.52-.59.28-.45.37-.7.13-.54.13-.85c0-.25-.04-.52-.12-.8-.07-.29-.2-.55-.39-.79a2.2 2.2 0 0 0-.73-.6c-.29-.15-.66-.23-1.11-.23-.41 0-.77.08-1.08.23-.31.16-.58.37-.79.64-.22.27-.38.59-.49.96s-.16.77-.16 1.2h1.19c.01-.27.03-.53.08-.77.04-.24.11-.45.21-.62.09-.18.22-.32.38-.42s.35-.15.59-.15c.26 0 .47.05.63.14.15.09.28.21.37.35q.135.21.18.45c.03.16.05.31.05.45-.01.31-.08.58-.22.82-.14.23-.32.45-.53.65-.22.21-.46.39-.71.57q-.39.27-.75.54c-.5.36-.89.78-1.17 1.27S5 11.35 4.99 12h5v-1.15H6.43c.05-.17.14-.33.27-.49.13-.15.29-.29.46-.44m8.5-1.56c-.23-.35-.54-.57-.95-.65v-.02c.34-.13.6-.34.76-.63q.24-.435.24-1.02c0-.34-.06-.64-.19-.9s-.3-.47-.51-.64-.45-.3-.72-.38c-.27-.09-.54-.13-.82-.13-.36 0-.68.07-.96.2s-.53.32-.72.55c-.2.23-.36.51-.47.83s-.18.66-.19 1.04h1.15c-.01-.2.01-.39.06-.58s.12-.36.22-.51.22-.27.37-.36.32-.13.53-.13c.32 0 .59.1.79.3.21.2.31.46.31.79 0 .23-.05.43-.14.59s-.21.29-.35.38c-.15.09-.32.16-.51.19-.19.04-.38.05-.57.04v.93c.23-.01.45 0 .67.02s.42.08.59.17c.18.09.32.23.43.4.11.18.16.41.16.71q0 .66-.39 1.02c-.26.24-.58.36-.97.36-.45 0-.79-.16-1.02-.47s-.33-.7-.32-1.17H11c.01.4.06.77.17 1.1s.26.61.47.85c.21.23.46.42.77.54.31.13.67.19 1.08.19.34 0 .66-.05.96-.16s.57-.27.8-.47.41-.45.55-.74c.13-.27.2-.6.2-.97 0-.5-.11-.92-.34-1.27"/>',
  text: '<path d="M15.02 5c0-1.66-1.34-3-3-3s-3 1.34-3 3a2.996 2.996 0 0 0 3.6 2.94C12.1 9.76 11.14 11 10.02 11c-.55 0-1 .45-1 1s.45 1 1 1c2.76 0 5-3.13 5-7 0-.2-.02-.39-.04-.58.01-.14.04-.28.04-.42m-11-3c-1.66 0-3 1.34-3 3a2.996 2.996 0 0 0 3.6 2.94C4.1 9.76 3.14 11 2.02 11c-.55 0-1 .45-1 1s.45 1 1 1c2.76 0 5-3.13 5-7 0-.2-.02-.39-.04-.58.01-.14.04-.28.04-.42 0-1.66-1.35-3-3-3"/>',
  tick: '<path d="M14 3c-.28 0-.53.11-.71.29L6 10.59l-3.29-3.3a1.003 1.003 0 0 0-1.42 1.42l4 4c.18.18.43.29.71.29s.53-.11.71-.29l8-8A1.003 1.003 0 0 0 14 3"/>',
  go: '<path d="m14.7 7.29-5-5a.97.97 0 0 0-.71-.3 1.003 1.003 0 0 0-.71 1.71l3.29 3.29H1.99c-.55 0-1 .45-1 1s.45 1 1 1h9.59l-3.29 3.29a1.003 1.003 0 0 0 1.42 1.42l5-5c.18-.18.29-.43.29-.71s-.12-.52-.3-.7"/>',
  x: '<path d="m9.41 8 3.29-3.29c.19-.18.3-.43.3-.71a1.003 1.003 0 0 0-1.71-.71L8 6.59l-3.29-3.3a1.003 1.003 0 0 0-1.42 1.42L6.59 8 3.3 11.29c-.19.18-.3.43-.3.71a1.003 1.003 0 0 0 1.71.71L8 9.41l3.29 3.29c.18.19.43.3.71.3a1.003 1.003 0 0 0 .71-1.71z"/>',
  people: '<path d="M6 2a2.8 2.8 0 1 1 0 5.6A2.8 2.8 0 0 1 6 2zM.8 14c0-3.3 2-5.3 5.2-5.3s5.2 2 5.2 5.3zM11 3.2a2.3 2.3 0 0 1 0 4.5 4.5 4.5 0 0 0 0-4.5zM12.7 14c0-2.2-.6-3.9-1.8-5.2 2.6 0 4.3 1.9 4.3 5.2z"/>',
};

/** Each kind's glyph and its colour (a class; the colours are the --ws-* tokens in assets/owner.css). */
const KIND = {
  customer: ["customer", "customer"], order: ["order", "order"], order_line: ["lines", "line"], return: ["lines", "rose"], price: ["price", "price"],
  agreed_price: ["price", "navy"], payment: ["money", "teal"], quote: ["quote", "violet"], quote_line: ["lines", "violet"],
  item: ["item", "item"], stock: ["stock", "stock"], supplier: ["supplier", "supplier"], supplier_bill: ["bill", "bill"],
  purchase_order: ["purchase", "purchase"], answer: ["words", "teal"], correction: ["alert", "rose"], job: ["job", "red"], material: ["material", "indigo"],
};

/** What else is marked: a thing that waits, a list, a place to go. */
const OTHER = {
  list: ["list", "blue"], words: ["words", "violet"], edit: ["edit", "indigo"], join: ["join", "orange"], alert: ["alert", "red"], clock: ["clock", "orange"], check: ["check", "green"],
  file: ["file", "cerulean"], map: ["map", "teal"], thing: ["thing", "slate"], calendar: ["calendar", "orange"], up: ["up", "red"], star: ["star", "navy"], key: ["key", "slate"], people: ["people", "teal"],
  storage: ["upload", "navy"], database: ["lines", "teal"],
};

/**
 * The four systems, each with one mark, one colour and one job, the same wherever the signed-in app and our own page name it.
 * The public site keeps its own look: he does not want this on it. Hagen, 2026-12-22: "Really distinguish Poneglyph,
 * Argo, and everything else from one another." The name never stands without its job: a shop owner has met neither.
 */
export const SYSTEMS = {
  hubris: { name: "Hubris", does: "builds your software", look: ["build", "blue"] },
  poneglyph: { name: "Poneglyph", does: "maps your business", look: ["map", "teal"] },
  argo: { name: "Argo", does: "checks every change", look: ["check", "green"] },
  hermes: { name: "Hermes", does: "connects your own AI", look: ["join", "violet"] },
};
export const glyph = (name) => `<svg class="ic" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">${D[name] ?? D.thing}</svg>`;
const square = ([name, colour], size) => `<span class="ic-tile is-${colour}${size ? ` is-${size}` : ""}" aria-hidden="true">${glyph(name)}</span>`;
export const tile = (key, size = "") => square(KIND[key] ?? OTHER[key] ?? byName(key), size);
/**
 * A kind of the business's own is drawn by what its name says, where there is a drawing for it: the first that fits. One with none keeps the plain one.
 */
const NAMED = [
  [/\b(jobs?|machines?|press(?:es)?|tool(?:s|ing)?|dies?|mou?lds?|lathes?|mills?|equipment|services?|repairs?|maintenance|gauges?|fixtures?|kilns?|ovens?|saws?|sewing)\b/, ["job", "red"]],
  [/\b(calendar|schedules?|bookings?|shifts?|installs?|rota|days?|planner|plan|appointments?|inspections?)\b/, ["calendar", "orange"]],
  [/\b(quotes?|estimates?|bids?|proposals?)\b/, ["quote", "violet"]], [/\b(prices?|pricing|rates?|costs?)\b/, ["price", "navy"]],
  [/\b(call|contacts?|staff|crews?|people|drivers?|employees?|operators?|team|who|reps?|training)\b/, ["people", "teal"]],
  [/\b(trucks?|vans?|vehicles?|deliver(?:y|ies)|routes?|loads?|shipments?|freight|trailers?)\b/, ["supplier", "supplier"]],
  [/\b(racks?|shelf|shelves|bins?|stock|counts?|warehouses?|storage|yards?|locations?|inventory|on hand)\b/, ["stock", "stock"]],
  [/\b(rolls?|bolts?|sheets?|coils?|fabrics?|materials?|bars?|plates?|lumber|resins?|inks?|flours?|reels?)\b/, ["material", "indigo"]],
  [/\b(certificates?|certs?|permits?|licen[cs]es?|drawings?|contracts?|documents?|insurance|papers?)\b/, ["file", "cerulean"]],
  [/\b(keys?|passwords?)\b/, ["key", "slate"]], [/\b(scrap|defects?|complaints?|issues?|problems?|rejects?|waste|returns?|rework)\b/, ["alert", "rose"]],
  [/\b(payments?|deposits?|invoices?|cash|expenses?)\b/, ["money", "teal"]], [/\b(orders?|tickets?)\b/, ["order", "order"]],
  [/\b(items?|parts?|products?|kits?|boxes|box|samples?)\b/, ["item", "item"]], [/\b(customers?|clients?|accounts?|sites?|shops?)\b/, ["customer", "customer"]],
  [/\b(logs?|lines?|readings?|checks?|tests?)\b/, ["list", "blue"]],
];
const byName = (kind) => { const said = String(kind ?? "").replace(/_/g, " "); return NAMED.find(([re]) => re.test(said))?.[1] ?? OTHER.thing; };
/** A kind's glyph and colour by name, where the tile is drawn some other way (the map's drawing). */
export const kindLook = (kind) => KIND[kind] ?? byName(kind);
export const kindTile = (kind, size = "") => square(kindLook(kind), size);

/** A system's mark, its name and its job, on one line: what heads the part of a screen that is its work. */
export const systemLine = (key) => `<p class="sy-line">${square(SYSTEMS[key].look, "s")}<span><b>${SYSTEMS[key].name}</b> ${SYSTEMS[key].does}</span></p>`;
export const systemTile = (key) => square(SYSTEMS[key].look, "");

/** What a list is about, read from its name: the first that fits. A list named for nothing here takes the list's own tile. */
const ABOUT = [
  [/\b(past due|overdue|owe|pay|paid|payment)/i, "payment"], [/\b(late|quiet|usual|stopped|lately|slipp|watch|lapsed)/i, "clock"],
  [/\bsupplier/i, "supplier"], [/\b(price|priced|cost|margin)/i, "price"], [/\b(stock|running low|low|reorder|shelf)/i, "stock"],
  [/\bquote/i, "quote"], [/\b(top|biggest|best)\b/i, "star"], [/\b(not buying|never bought|item|product)/i, "item"],
  [/\border/i, "order"], [/\bcustomer|account/i, "customer"], [/\bjob|machine|service/i, "job"],
];
export const listTile = (name, size = "") => tile(ABOUT.find(([re]) => re.test(String(name)))?.[1] ?? "list", size);
