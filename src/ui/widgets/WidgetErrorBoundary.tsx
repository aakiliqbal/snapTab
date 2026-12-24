import { Component, type ErrorInfo, type ReactNode } from "react";

type Props = {
  widgetName: string;
  children: ReactNode;
  onUninstall?: () => void;
};

type State = {
  hasError: boolean;
  message: string;
};

export class WidgetErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: "" };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error.message || "Widget failed to render."
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(`SnapTab widget "${this.props.widgetName}" crashed:`, error, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      return (
        <section className="widget-surface widget-fallback" role="alert">
          <strong>{this.props.widgetName}</strong>
          <span>{this.state.message}</span>
          {this.props.onUninstall ? (
            <button className="declarative-button" onClick={this.props.onUninstall} type="button">
              Uninstall widget
            </button>
          ) : null}
        </section>
      );
    }

    return this.props.children;
  }
}
