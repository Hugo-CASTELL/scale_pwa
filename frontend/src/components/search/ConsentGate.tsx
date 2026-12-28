import { Button } from '../Buttons'

type ConsentGateProps = {
  /** What the feature sends or keeps, and why agreeing turns it on. */
  text: string
  action: string
  onAsk: () => void
}

/** Asked before the camera turns on, not after: what it captures leaves the device. */
export default function ConsentGate({ text, action, onAsk }: ConsentGateProps) {
  return (
    <div className="m-auto flex flex-col items-center gap-4 py-2 text-center">
      <p className="text-sm text-ink-2">{text}</p>
      <Button className="px-6" onPress={onAsk}>
        {action}
      </Button>
    </div>
  )
}
