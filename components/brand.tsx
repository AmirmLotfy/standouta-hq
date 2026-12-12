/** Standouta marks, drawn from the public site's own artwork (standouta.com brand masters). */
const LETTERS: [number, string][] = [[0, "M55 29H26C10 29 2 38 2 49C2 59 9 65 20 69L39 75C43 77 46 79 46 83C46 87 42 89 36 89H3V102H37C53 102 62 94 62 82C62 70 55 64 43 60L24 54C19 52 17 50 17 47C17 43 20 41 27 41H55Z"],
  [70, "M10 8H25V29H45V42H25V78C25 85 28 89 35 89H45V102H33C18 102 10 94 10 79V42H0V29H10Z"],
  [123, "M61 29H76V102H61V92C55 100 47 104 37 104C16 104 2 88 2 65C2 43 16 27 37 27C47 27 56 31 61 38ZM61 65C61 50 52 40 39 40C26 40 17 50 17 65C17 81 26 91 39 91C52 91 61 81 61 65Z"],
  [207, "M2 29H17V40C22 32 30 27 41 27C60 27 70 40 70 58V102H55V60C55 47 49 40 38 40C26 40 17 50 17 63V102H2Z"],
  [285, "M61 0H76V102H61V92C55 100 47 104 37 104C16 104 2 88 2 65C2 43 16 27 37 27C47 27 56 31 61 38ZM61 65C61 50 52 40 39 40C26 40 17 50 17 65C17 81 26 91 39 91C52 91 61 81 61 65Z"],
  [369, "M40 27C63 27 79 43 79 65C79 88 63 104 40 104C17 104 1 88 1 65C1 43 17 27 40 27ZM40 40C25 40 16 50 16 65C16 81 25 91 40 91C55 91 64 81 64 65C64 50 55 40 40 40Z"],
  [456, "M2 29H17V71C17 84 23 91 34 91C46 91 55 81 55 68V29H70V102H55V91C50 99 42 104 31 104C12 104 2 91 2 73Z"],
  [534, "M10 8H25V29H45V42H25V78C25 85 28 89 35 89H45V102H33C18 102 10 94 10 79V42H0V29H10Z"],
  [587, "M61 29H76V102H61V92C55 100 47 104 37 104C16 104 2 88 2 65C2 43 16 27 37 27C47 27 56 31 61 38ZM61 65C61 50 52 40 39 40C26 40 17 50 17 65C17 81 26 91 39 91C52 91 61 81 61 65Z"]];
export function Wordmark({ className = "h-5 w-auto", title = "standouta" }: { className?: string; title?: string }) {
  return (
    <svg viewBox="0 0 665 106" fill="currentColor" className={className} role="img" aria-label={title}>
      {LETTERS.map(([x, d]) => <path key={x} transform={`translate(${x})`} d={d} fillRule="evenodd" />)}
    </svg>
  );
}
export function Mark({ className = "h-8 w-8" }: { className?: string }) {
  // The favicon of standouta.com: the offset symbol on a citron tile.
  return (
    <span className={`inline-grid place-items-center rounded-[22%] bg-citron text-[#20211f] ${className}`}>
      <svg viewBox="0 0 100 100" fill="currentColor" className="h-[80%] w-[80%]" aria-hidden>
        <path d="M8 42C8 30 18 20 30 20H64L32 52C23 61 20 70 20 82V92H8Z" />
        <path d="M78 8H90V58C90 70 80 80 68 80H34L66 48C75 39 78 30 78 18Z" />
      </svg>
    </span>
  );
}
