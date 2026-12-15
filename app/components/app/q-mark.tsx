import Image from 'next/image'

/**
 * The assistant's mark: the FolioQ logo with a soft glow breathing behind it.
 */
export default function QMark({ className = '' }: { className?: string }) {
  return (
    <span aria-hidden="true" className={`qmark relative block ${className}`}>
      <span className="qmark-glow absolute inset-[12%] rounded-full bg-mint-400/40 blur-xl" />
      <Image
        src="/folioq-logo-q.png"
        alt=""
        width={96}
        height={96}
        className="relative h-full w-full rounded-full"
      />
    </span>
  )
}
