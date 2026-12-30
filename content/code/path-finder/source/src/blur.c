/* One pass along a row. */
void blur(float *row, int n) {
  float last = row[0];
  for (int i = 1; i < n - 1; i++) {
    float mid = (last + row[i] + row[i + 1]) / 3;
    last = row[i];
    row[i] = mid;
  }
}
