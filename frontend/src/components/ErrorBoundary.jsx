import { Component } from 'react'

export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { hasError: false, message: '' }
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, message: error?.message || 'Unexpected rendering error' }
  }

  handleReset = () => {
    this.setState({ hasError: false, message: '' })
    this.props.onReset?.()
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="mx-auto my-12 max-w-lg rounded-2xl border border-red-500/40 bg-zinc-950/90 p-6 text-zinc-100 shadow-2xl">
          <div className="font-mono text-xs font-bold uppercase tracking-widest text-red-400">
            Module Recovery
          </div>
          <h2 className="mt-1 text-lg font-bold text-zinc-100">Something went wrong in this view</h2>
          <p className="mt-2 rounded-lg border border-zinc-800 bg-zinc-900/80 px-3 py-2 font-mono text-xs text-red-200">
            {this.state.message}
          </p>
          <div className="mt-4 flex gap-3">
            <button
              type="button"
              onClick={this.handleReset}
              className="rounded-lg border border-emerald-500/40 bg-emerald-500/20 px-4 py-2 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/30 cursor-pointer"
            >
              Return to Gallery
            </button>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="rounded-lg border border-zinc-700 bg-zinc-800 px-4 py-2 text-xs font-semibold text-zinc-200 hover:bg-zinc-700 cursor-pointer"
            >
              Reload App
            </button>
          </div>
        </div>
      )
    }

    return this.props.children
  }
}
