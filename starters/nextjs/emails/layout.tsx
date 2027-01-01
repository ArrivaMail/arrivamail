import type { ReactNode } from "react";
import { Body, Container, Head, Heading, Html, Preview } from "react-email";

export const button = {
  background: "#0b5cad", color: "#ffffff", padding: "12px 18px", borderRadius: 6, fontWeight: 600,
};

export function Layout({ preview, title, children }: { preview: string; title: string; children: ReactNode }) {
  return (
    <Html lang="en">
      <Head />
      <Preview>{preview}</Preview>
      <Body style={{ background: "#ffffff", color: "#1a2332", fontFamily: "Helvetica, Arial, sans-serif" }}>
        <Container style={{ maxWidth: 480, padding: 24 }}>
          <Heading style={{ fontSize: 24, margin: "0 0 8px" }}>{title}</Heading>
          {children}
        </Container>
      </Body>
    </Html>
  );
}
