/** Lightweight page-body placeholders; global navigation and actions stay mounted. */
export function WorkspaceLoading({ demo = false }: { demo?: boolean }) {
  return (
    <div
      className="bv-route-loading"
      role="status"
      aria-label={demo ? "Loading demo page" : "Loading household page"}
      aria-busy="true"
    >
      <span className="bv-sr-only">Loading page</span>
      <div className="bv-loading-heading" aria-hidden="true" />
      <div className="bv-loading-panel" aria-hidden="true">
        <i />
        <i />
        <i />
      </div>
      <div className="bv-loading-panel bv-loading-list" aria-hidden="true">
        <i />
        <i />
        <i />
        <i />
      </div>
    </div>
  );
}
