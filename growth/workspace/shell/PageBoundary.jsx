import React from "react";
export const Unbuilt = () => <p>This page is being built.</p>;
// A page file can disappear after a new release. A reload gets the current one.
export class PageBoundary extends React.Component {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div role="alert">
        This page did not load. <button onClick={() => location.reload()}>Reload</button>
      </div>
    );
  }
}
