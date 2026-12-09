export const VRFCostSimulator = () => {
  const [vrfpm, setVrfpm] = useState(5);
  const [vrfpmInput, setVrfpmInput] = useState("5");
  const [tier, setTier] = useState("solana-standard"); // "solana-standard" | "solana-fast" | "er"
  const [periodDays, setPeriodDays] = useState(30); // 30 | 365
  const [solPriceUSD, setSolPriceUSD] = useState(200);
  const [solPriceInput, setSolPriceInput] = useState("200");
  const [delegationCount, setDelegationCount] = useState(1);
  const [delegationInput, setDelegationInput] = useState("1");
  const [paidCommitCount, setPaidCommitCount] = useState(0);
  const [paidCommitInput, setPaidCommitInput] = useState("0");

  const chartRef = useRef(null);
  const chartContainerRef = useRef(null);
  const width = 600;
  const [chartWidth, setChartWidth] = useState(width);

  useEffect(() => {
    const container = chartContainerRef.current;
    if (!container) return;
    const updateWidth = () => {
      setChartWidth(Math.min(width, Math.max(280, container.clientWidth)));
    };
    updateWidth();
    const observer = new ResizeObserver(updateWidth);
    observer.observe(container);
    return () => observer.disconnect();
  }, []);

  // Fees in SOL
  const alternativeVrfFeePerTx = 0.002;
  const erFeePerSession = 0.003;
  const erFeePerCommit = 0.001;
  const tiers = {
    "solana-standard": { label: "Solana (1–2s · 0.0005 SOL)", shortLabel: "MagicBlock VRF (1–2s)", feePerTx: 0.0005, isER: false },
    "solana-fast": { label: "Solana (<500ms · 0.0008 SOL)", shortLabel: "MagicBlock VRF (<500ms)", feePerTx: 0.0008, isER: false },
    er: { label: "With ER (<50ms · Free)", shortLabel: "MagicBlock VRF (ER)", feePerTx: 0.0, isER: true },
  };
  const selectedTier = tiers[tier];
  const isER = selectedTier.isER;
  const periodLabel = periodDays === 30 ? "30 days" : "year";

  const minutesPerDay = 24 * 60;
  const totalRequests = vrfpm * minutesPerDay * periodDays;

  const alternativeVrfCostSOL = totalRequests * alternativeVrfFeePerTx;
  const alternativeVrfCost = alternativeVrfCostSOL * solPriceUSD;

  const requestCostSOL = totalRequests * selectedTier.feePerTx;
  const delegationCostSOL = isER ? delegationCount * erFeePerSession : 0;
  const commitCostSOL = isER ? paidCommitCount * erFeePerCommit : 0;
  const magicblockVrfCostSOL = requestCostSOL + delegationCostSOL + commitCostSOL;
  const magicblockVrfCost = magicblockVrfCostSOL * solPriceUSD;

  const alternativePerRequestUSD = alternativeVrfFeePerTx * solPriceUSD;
  const magicblockPerRequestUSD = totalRequests > 0 ? magicblockVrfCost / totalRequests : 0;

  const height = 250;
  const plotTop = 35;
  const plotBottom = 180;
  const barWidth = Math.min(140, chartWidth * 0.34);
  const otherVrfBarCenter = chartWidth / 4;
  const magicblockBarCenter = (chartWidth * 3) / 4;
  const chartMax = Math.max(alternativeVrfCost, magicblockVrfCost, 1) * 1.25;
  const barHeightForCost = (cost) => cost === 0 ? 0 : Math.max(4, (cost / chartMax) * (plotBottom - plotTop));
  const otherVrfBarHeight = barHeightForCost(alternativeVrfCost);
  const magicblockBarHeight = barHeightForCost(magicblockVrfCost);

  const formatCount = (n) => Math.round(n).toLocaleString();
  const formatSOL = (n) => `${n.toLocaleString(undefined, { maximumFractionDigits: 4 })} SOL`;
  const formatCost = (amount) => `$${amount.toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
  const formatUnitCost = (amount) => {
    if (amount === 0) return "$0";
    if (amount < 0.0001) return "<$0.0001";
    return `$${amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 4 })}`;
  };

  const handleIntInput = (setter, inputSetter, min, max) => (e) => {
    const raw = e.target.value;
    inputSetter(raw);
    const digits = raw.replace(/[^0-9]/g, "");
    if (!digits) return;
    const parsed = Math.min(max, Math.max(min, Number(digits)));
    if (Number.isFinite(parsed)) setter(parsed);
  };

  const handleSolPriceInput = (e) => {
    const raw = e.target.value;
    setSolPriceInput(raw);
    const cleaned = raw.replace(/[^0-9.]/g, "");
    if (!cleaned) return;
    const parsed = Number(cleaned);
    if (Number.isFinite(parsed) && parsed >= 0) setSolPriceUSD(Math.min(100_000, parsed));
  };

  const copyChart = async () => {
    const svg = chartRef.current;
    if (!svg) return;
    const exportScale = 2;
    const exportSvg = svg.cloneNode(true);
    exportSvg.setAttribute("width", String(chartWidth * exportScale));
    exportSvg.setAttribute("height", String(height * exportScale));
    exportSvg.setAttribute("viewBox", `0 0 ${chartWidth} ${height}`);
    const source = new XMLSerializer().serializeToString(exportSvg);
    const svgText = source.includes("xmlns=")
      ? source
      : source.replace("<svg", '<svg xmlns="http://www.w3.org/2000/svg"');

    try {
      if (!navigator.clipboard?.write || !window.ClipboardItem) {
        throw new Error("Image clipboard access is unavailable");
      }

      const svgBlob = new Blob([svgText], { type: "image/svg+xml" });
      const pngPromise = (async () => {
        const svgUrl = URL.createObjectURL(svgBlob);
        try {
          const image = new Image();
          image.src = svgUrl;
          await image.decode();
          const canvas = document.createElement("canvas");
          canvas.width = chartWidth * exportScale;
          canvas.height = height * exportScale;
          const context = canvas.getContext("2d");
          if (!context) throw new Error("Canvas is unavailable");
          context.drawImage(image, 0, 0, canvas.width, canvas.height);
          const pngBlob = await new Promise((resolve, reject) => {
            canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error("Could not render chart")), "image/png");
          });
          return pngBlob;
        } finally {
          URL.revokeObjectURL(svgUrl);
        }
      })();

      const clipboardData = { "image/png": pngPromise };
      if (window.ClipboardItem.supports?.("image/svg+xml")) {
        clipboardData["image/svg+xml"] = svgBlob;
      }
      await navigator.clipboard.write([new window.ClipboardItem(clipboardData)]);
    } catch (error) {
      console.error("Could not copy chart", error);
    }
  };

  const buttonStyle = (active) => ({
    padding: "0.35rem 0.7rem",
    fontSize: "13px",
    borderRadius: "6px",
    border: active ? "1px solid #2545F6" : "1px solid #888",
    backgroundColor: active ? "#2545F6" : "transparent",
    color: active ? "#fff" : "inherit",
    cursor: "pointer",
    fontWeight: active ? 600 : 400,
  });

  const inputStyle = {
    display: "block",
    boxSizing: "border-box",
    width: "100%",
    marginTop: "0.35rem",
    padding: "0.35rem 0.5rem",
    border: "1px solid #888",
    borderRadius: "4px",
    backgroundColor: "transparent",
    color: "inherit",
    fontSize: "14px",
  };

  return (
    <div style={{ width: "100%" }}>
      {/* Tier and period selectors */}
      <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: "0.75rem", marginBottom: "1rem" }}>
        <div role="group" aria-label="VRF tier" style={{ display: "flex", flexWrap: "wrap", gap: "0.4rem" }}>
          {Object.entries(tiers).map(([key, item]) => (
            <button key={key} type="button" onClick={() => setTier(key)} style={buttonStyle(tier === key)}>
              {item.label}
            </button>
          ))}
        </div>
        <div role="group" aria-label="Simulation period" style={{ display: "flex", gap: "0.4rem" }}>
          <button type="button" onClick={() => setPeriodDays(30)} style={buttonStyle(periodDays === 30)}>
            30 days
          </button>
          <button type="button" onClick={() => setPeriodDays(365)} style={buttonStyle(periodDays === 365)}>
            1 year
          </button>
        </div>
      </div>

      {/* Request rate slider + input */}
      <div style={{ marginBottom: "0.75rem" }}>
        <label style={{ display: "block", fontSize: "14px" }}>
          VRF requests per minute
          <span style={{ display: "flex", alignItems: "center", gap: "1rem", marginTop: "0.35rem" }}>
            <input
              type="text"
              inputMode="numeric"
              value={vrfpmInput}
              onChange={handleIntInput(setVrfpm, setVrfpmInput, 1, 1000)}
              onBlur={() => setVrfpmInput(formatCount(vrfpm))}
              style={{ ...inputStyle, width: "7rem", flex: "0 0 7rem", marginTop: 0 }}
            />
            <input
              type="range"
              min="1"
              max="100"
              step="1"
              value={Math.min(vrfpm, 100)}
              onChange={(e) => {
                const next = Number(e.target.value);
                setVrfpm(next);
                setVrfpmInput(formatCount(next));
              }}
              aria-label="Adjust VRF requests per minute"
              style={{ width: "100%", margin: 0 }}
            />
          </span>
        </label>
      </div>

      {/* SOL price and optional ER session/commit inputs */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: "1rem", marginBottom: "1rem" }}>
        <label style={{ fontSize: "14px" }}>
          Assumed SOL price (USD)
          <input
            type="text"
            inputMode="decimal"
            value={solPriceInput}
            onChange={handleSolPriceInput}
            onBlur={() => setSolPriceInput(String(solPriceUSD))}
            style={inputStyle}
          />
        </label>
        {isER && (
          <>
            <label style={{ fontSize: "14px" }}>
              ER delegation sessions ({periodLabel})
              <input
                type="text"
                inputMode="numeric"
                value={delegationInput}
                onChange={handleIntInput(setDelegationCount, setDelegationInput, 0, 1_000_000)}
                onBlur={() => setDelegationInput(formatCount(delegationCount))}
                style={inputStyle}
              />
            </label>
            <label style={{ fontSize: "14px" }}>
              Paid commits ({periodLabel})
              <input
                type="text"
                inputMode="numeric"
                value={paidCommitInput}
                onChange={handleIntInput(setPaidCommitCount, setPaidCommitInput, 0, 10_000_000)}
                onBlur={() => setPaidCommitInput(formatCount(paidCommitCount))}
                style={inputStyle}
              />
            </label>
          </>
        )}
      </div>

      {/* Summary */}
      <div style={{ marginTop: "0.75rem", lineHeight: 1.5, fontSize: "14px" }}>
        <p style={{ margin: "0 0 0.5rem" }}>
          <strong>{formatCount(totalRequests)} requests</strong> per {periodLabel} ({formatCount(vrfpm)}/min × 1,440 min/day × {periodDays} days).
        </p>

        {alternativeVrfCost > magicblockVrfCost ? (
          <p style={{ margin: "0 0 0.75rem" }}>
            You <strong>save {formatCost(alternativeVrfCost - magicblockVrfCost)}</strong> per {periodLabel}
            {magicblockVrfCost > 0 ? (
              <> ({(alternativeVrfCost / magicblockVrfCost).toLocaleString(undefined, { maximumFractionDigits: 2 })}× cheaper)</>
            ) : (
              <> because MagicBlock VRF inside an ER has no request fee</>
            )}
            .
          </p>
        ) : alternativeVrfCost < magicblockVrfCost ? (
          <p style={{ margin: "0 0 0.75rem" }}>
            MagicBlock VRF is estimated to cost <strong>{formatCost(magicblockVrfCost - alternativeVrfCost)} more</strong> per {periodLabel} for this workload.
          </p>
        ) : (
          <p style={{ margin: "0 0 0.75rem" }}>
            The estimated costs are equal for this workload.
          </p>
        )}
      </div>

      {/* Bar chart */}
      <div ref={chartContainerRef} style={{ width: "100%", margin: 0, position: "relative" }}>
        <button
          type="button"
          onClick={copyChart}
          title="Copy chart as SVG"
          aria-label="Copy chart as SVG"
          style={{ position: "absolute", top: "4px", right: "4px", zIndex: 1, display: "inline-flex", alignItems: "center", justifyContent: "center", padding: "2px", border: 0, borderRadius: "4px", background: "transparent", color: "currentColor", opacity: 0.45, cursor: "pointer" }}
        >
          <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
            <rect x="8" y="8" width="12" height="12" rx="2" />
            <path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" />
          </svg>
        </button>
        <svg
          ref={chartRef}
          viewBox={`0 0 ${chartWidth} ${height}`}
          width="100%"
          preserveAspectRatio="xMidYMid meet"
          style={{ height: "auto", overflow: "visible", fontFamily: "'IBM Plex Mono', monospace" }}
          role="img"
          aria-label={`Cost comparison over ${periodLabel} between other VRFs and ${selectedTier.shortLabel}`}
        >
          <rect x={otherVrfBarCenter - barWidth / 2} y={plotBottom - otherVrfBarHeight} width={barWidth} height={otherVrfBarHeight} rx="4" fill="#59e09d" />
          <text x={otherVrfBarCenter} y={plotBottom - otherVrfBarHeight - 10} textAnchor="middle" fontSize="16" fill="#168a55" fontWeight="700">{formatCost(alternativeVrfCost)}</text>
          <text x={otherVrfBarCenter} y={plotBottom + 28} textAnchor="middle" fontSize="13" fill="#59e09d">Other VRFs</text>

          <rect x={magicblockBarCenter - barWidth / 2} y={plotBottom - magicblockBarHeight} width={barWidth} height={magicblockBarHeight} rx="4" fill="#2545F6" />
          <text x={magicblockBarCenter} y={plotBottom - magicblockBarHeight - 10} textAnchor="middle" fontSize="16" fill="#2545F6" fontWeight="700">{formatCost(magicblockVrfCost)}</text>
          <text x={magicblockBarCenter} y={plotBottom + 28} textAnchor="middle" fontSize="13" fill="#2545F6">{selectedTier.shortLabel}</text>
        </svg>
      </div>

      <p style={{ width: "100%", margin: "0.25rem 0 0.75rem", textAlign: "right", fontSize: "12px", opacity: 0.75 }}>
        Assumed SOL price: ${solPriceUSD.toLocaleString()} USD/SOL · {periodDays}-day total
      </p>

      {/* Formula breakdown */}
      <div style={{ display: "flex", flexWrap: "wrap", gap: "1rem", marginTop: "0.75rem", marginBottom: "1rem", fontSize: "13px", lineHeight: 1.5 }}>
        <div style={{ flex: "1 1 220px", padding: "0.75rem", border: "1px solid #ddd", borderRadius: "6px" }}>
          <strong>Other VRFs ({periodLabel})</strong>
          <div>{formatCount(totalRequests)} requests × {formatSOL(alternativeVrfFeePerTx)} ({formatUnitCost(alternativePerRequestUSD)}/req)</div>
          <div><strong>Total: {formatSOL(alternativeVrfCostSOL)} → {formatCost(alternativeVrfCost)}</strong></div>
        </div>
        <div style={{ flex: "1 1 220px", padding: "0.75rem", border: "1px solid #ddd", borderRadius: "6px" }}>
          <strong>{selectedTier.shortLabel} ({periodLabel})</strong>
          {isER ? (
            <>
              <div>{formatCount(totalRequests)} VRF requests × 0 SOL (free)</div>
              <div>{formatCount(delegationCount)} delegation sessions × {formatSOL(erFeePerSession)} = {formatSOL(delegationCostSOL)}</div>
              <div>{formatCount(paidCommitCount)} paid commits × {formatSOL(erFeePerCommit)} = {formatSOL(commitCostSOL)}</div>
            </>
          ) : (
            <div>{formatCount(totalRequests)} requests × {formatSOL(selectedTier.feePerTx)} ({formatUnitCost(magicblockPerRequestUSD)}/req)</div>
          )}
          <div><strong>Total: {formatSOL(magicblockVrfCostSOL)} → {formatCost(magicblockVrfCost)}</strong></div>
          {!isER && (
            <div style={{ marginTop: "0.25rem", fontSize: "12px", opacity: 0.75 }}>
              Excludes Solana base and priority transaction fees to submit the request.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
