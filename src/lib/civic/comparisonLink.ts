export type ComparisonPlace = { zip: string; name: string | undefined };

export function comparisonParams(places: ComparisonPlace[], type: string) {
  const params = new URLSearchParams({ view: "compare", complaint: type });
  for (const place of places) {
    params.append("zip", place.zip);
    params.append("neighborhood", place.name ?? "");
  }
  return params;
}
