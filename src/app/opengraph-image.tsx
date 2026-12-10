import { ImageResponse } from "next/og";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          width: "100%",
          height: "100%",
          background: "#10241c",
          color: "#f4f7f2",
          padding: "72px",
        }}
      >
        <div style={{ fontSize: 28, letterSpacing: "0.18em", textTransform: "uppercase", opacity: 0.7 }}>QR Menu</div>
        <div style={{ display: "flex", flexDirection: "column", fontSize: 84, lineHeight: 0.95 }}>
          <div>A mesa pede.</div>
          <div>A cozinha vê.</div>
        </div>
      </div>
    ),
    size,
  );
}
