import Image from "next/image";

export function BaerVaultLogo({compact = false}: {compact?:boolean}) {
  return <strong className="vault-brand">
    <Image unoptimized src="/vault-mark.svg" width={36} height={36} alt={compact ? "BaerVault" : ""}/>
    {!compact && <span>Baer<span style={{color:"var(--vault-orange)"}}>Vault</span></span>}
  </strong>;
}
