import { Component, type ErrorInfo, type ReactNode } from 'react'

type Props = { children: ReactNode }
type State = { hasError: boolean }

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false }

  static getDerivedStateFromError(): State {
    return { hasError: true }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Unhandled UI error', error, info.componentStack)
  }

  render() {
    if (!this.state.hasError) return this.props.children

    return (
      <main className="page-center" role="alert">
        <h1>Something went wrong</h1>
        <p className="muted">
          SplitIt hit an unexpected error. Your data is safe; reload the page to continue.
        </p>
        <button className="btn btn-primary" type="button" onClick={() => window.location.reload()}>
          Reload SplitIt
        </button>
      </main>
    )
  }
}
