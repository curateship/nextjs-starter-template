import * as React from "react"
import { ScaleIcon } from "lucide-react"

import { ChoiceRow, FactRow } from "@/components/trade/setting-rows"
import {
  getAsterMarginModeLoadErrorMessage,
  getAsterMarginModeSaveErrorMessage,
  loadAsterMarginModes,
  saveAsterMarginMode,
} from "@/lib/api/trade/aster-margin-mode"
import type {
  AsterMarginMode,
  AsterMarginModeSetting,
} from "@/lib/trade/aster-margin-mode"
import { showErrorToast } from "@/lib/toast/error-toast"

const MODES: readonly { value: AsterMarginMode; label: string }[] = [
  { value: "isolated", label: "Isolated" },
  { value: "cross", label: "Cross" },
]

const ASTER_TIP =
  "Isolated uses USDT only. Cross can use USDC and Aster's other supported collateral. Every fresh position follows the wallet's choice."

/** Each Aster wallet's margin, a row each. */
export function AsterMarginRows({
  initialWallets,
}: {
  initialWallets?: AsterMarginModeSetting[] | null
}) {
  const mounted = React.useRef(false)
  const [wallets, setWallets] = React.useState<AsterMarginModeSetting[] | null>(
    initialWallets ?? null
  )
  const [loadFailed, setLoadFailed] = React.useState(false)
  const [busyWalletIds, setBusyWalletIds] = React.useState<Set<string>>(
    () => new Set()
  )

  const load = React.useCallback(() => {
    void loadAsterMarginModes()
      .then((answer) => {
        if (!mounted.current) return
        setWallets(answer)
        setLoadFailed(false)
      })
      .catch((error) => {
        if (!mounted.current) return
        setLoadFailed(true)
        showErrorToast(getAsterMarginModeLoadErrorMessage(error))
      })
  }, [])

  React.useEffect(() => {
    mounted.current = true
    load()
    return () => {
      mounted.current = false
    }
  }, [load])

  const changeMode = async (walletId: string, mode: AsterMarginMode) => {
    const beforeMode = wallets?.find(
      (wallet) => wallet.walletId === walletId
    )?.mode
    setWallets(
      (current) =>
        current?.map((wallet) =>
          wallet.walletId === walletId ? { ...wallet, mode } : wallet
        ) ?? null
    )
    setBusyWalletIds((current) => new Set(current).add(walletId))
    try {
      const saved = await saveAsterMarginMode(walletId, mode)
      setWallets(
        (current) =>
          current?.map((wallet) =>
            wallet.walletId === walletId ? saved : wallet
          ) ?? null
      )
    } catch (error) {
      if (beforeMode) {
        setWallets(
          (current) =>
            current?.map((wallet) =>
              wallet.walletId === walletId
                ? { ...wallet, mode: beforeMode }
                : wallet
            ) ?? null
        )
      }
      showErrorToast(getAsterMarginModeSaveErrorMessage(error))
    } finally {
      setBusyWalletIds((current) => {
        const next = new Set(current)
        next.delete(walletId)
        return next
      })
    }
  }

  const look = { icon: <ScaleIcon />, tip: ASTER_TIP }
  if (wallets === null) {
    return (
      <ChoiceRow
        {...look}
        label="Aster margin"
        options={MODES}
        selected={null}
        onRetry={
          loadFailed
            ? () => {
                setLoadFailed(false)
                load()
              }
            : undefined
        }
        onPick={() => {}}
      />
    )
  }
  if (wallets.length === 0) {
    return (
      <FactRow
        {...look}
        label="Aster margin"
        value="No wallet"
        empty
        tip={`${ASTER_TIP} Connect and switch on an Aster mainnet wallet to choose its margin mode.`}
      />
    )
  }
  return wallets.map((wallet) => (
    <ChoiceRow
      key={wallet.walletId}
      {...look}
      // One wallet needs no name. With more, each row says whose it is.
      label={wallets.length === 1 ? "Aster margin" : `Aster, ${wallet.label}`}
      options={MODES}
      selected={wallet.mode}
      busy={busyWalletIds.has(wallet.walletId)}
      onPick={(mode) => void changeMode(wallet.walletId, mode)}
    />
  ))
}
