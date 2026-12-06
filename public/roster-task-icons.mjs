// Shared visual vocabulary for Roster admission and hospital-return tasks.
export function rosterTaskIcon(kind){
 const path=kind==='medication'
  ? '<rect x="7" y="2" width="10" height="20" rx="5" transform="rotate(45 12 12)"/><path d="m8.5 8.5 7 7"/>'
  : kind==='new-patient'
  ? '<circle cx="9" cy="7" r="3"/><path d="M3 20v-2a6 6 0 0 1 12 0v2M19 7v6M16 10h6"/>'
  : '<path d="M6 3h8l4 4v14H6zM14 3v5h4M9 12h6M9 16h6"/>';
 return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`;
}
