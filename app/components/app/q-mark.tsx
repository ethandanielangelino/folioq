import Image from 'next/image'

/**
 * The assistant's mark: the FolioQ logo in two layers. The ring turns slowly
 * while the tail stays put, so it always reads as a Q, and a soft glow
 * breathes behind it. Both stop for people who ask for reduced motion.
 */
export default function QMark({ className = '' }: { className?: string }) {
  return (
    <span aria-hidden="true" className={`qmark relative block ${className}`}>
      <span className="qmark-glow absolute inset-[12%] rounded-full bg-mint-400/40 blur-xl" />
      <Image src="/folioq-q-ring.png" alt="" width={96} height={96} className="qmark-spin relative h-full w-full" />
      <Image src="/folioq-q-tail.png" alt="" width={96} height={96} className="absolute inset-0 h-full w-full" />
    </span>
  )
}
