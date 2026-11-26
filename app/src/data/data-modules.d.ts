/** JSON do `npm run content` sinh ra; Vite alias '@data' trỏ tới generated/data (hoặc fixture-data). */
declare module '@data/*' {
  const value: unknown;
  export default value;
}
