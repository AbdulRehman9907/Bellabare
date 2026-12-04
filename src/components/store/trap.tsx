/** A box people never see. Spam bots fill in every box, so a filled one gives them away. */
export function Trap() {
  return (
    <div aria-hidden="true" style={{ position: "absolute", left: "-10000px", width: 1, height: 1, overflow: "hidden" }}>
      <label>
        Leave this empty
        <input type="text" name="leave_empty" tabIndex={-1} autoComplete="off" defaultValue="" />
      </label>
    </div>
  );
}
