/* Turns the bytes of a word round. */
unsigned swap(unsigned v) {
  return v >> 24 | (v >> 8 & 0xff00) | (v << 8 & 0xff0000) | v << 24;
}
