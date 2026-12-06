/** Four decorative crop marks from the Accordel design kit. */
export function CropMarks() {
  return <>{[0, 1, 2, 3].map(i => <i key={i} className="ac-mark" aria-hidden="true" />)}</>;
}
