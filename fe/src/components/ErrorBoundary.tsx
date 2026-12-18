import { Component, type ErrorInfo, type ReactNode } from 'react'
import { useLocation } from 'react-router'

import CrashPage from '../pages/CrashPage'

interface BoundaryProps {
  resetKey: string
  children: ReactNode
}

interface BoundaryState {
  failed: boolean
  key: string
}

class Boundary extends Component<BoundaryProps, BoundaryState> {
  state: BoundaryState = { failed: false, key: this.props.resetKey }

  static getDerivedStateFromError(): Partial<BoundaryState> {
    return { failed: true }
  }

  static getDerivedStateFromProps(props: BoundaryProps, state: BoundaryState): Partial<BoundaryState> | null {
    return props.resetKey === state.key ? null : { failed: false, key: props.resetKey }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(error, info.componentStack)
  }

  private retry = () => this.setState({ failed: false })

  render() {
    return this.state.failed ? <CrashPage onHome={this.retry} /> : this.props.children
  }
}

/** Catches an error thrown while its children render and shows the 500 page instead of a blank screen.
 *  It recovers by itself when the address changes. */
function ErrorBoundary({ children }: { children: ReactNode }) {
  const { pathname } = useLocation()
  return <Boundary resetKey={pathname}>{children}</Boundary>
}

export default ErrorBoundary
