package project

import (
	"bytes"
	"encoding/base64"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestDecodeDataURLAndExportPDF(t *testing.T) {
	payload := []byte{0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10}
	url := "data:image/jpeg;base64," + base64.StdEncoding.EncodeToString(payload)

	decoded, err := DecodeDataURL(url)
	if err != nil {
		t.Fatalf("DecodeDataURL failed: %v", err)
	}
	if !bytes.Equal(decoded, payload) {
		t.Fatalf("decoded mismatch: got %v want %v", decoded, payload)
	}

	pdf, err := WrapJPEGAsPDF(decoded, 1280, 720)
	if err != nil {
		t.Fatalf("WrapJPEGAsPDF failed: %v", err)
	}
	if !bytes.HasPrefix(pdf, []byte("%PDF-1.4")) || !bytes.Contains(pdf, []byte("/DCTDecode")) || !bytes.Contains(pdf, []byte("%%EOF")) {
		t.Fatalf("invalid PDF structure generated")
	}

	outPath := filepath.Join(t.TempDir(), "test.pdf")
	if err := ExportImageToPath(outPath, "pdf", decoded, 1280, 720); err != nil {
		t.Fatalf("ExportImageToPath failed: %v", err)
	}
}

func TestExportSVG(t *testing.T) {
	svgInput := `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300" viewBox="0 0 400 300"><line x1="0" y1="0" x2="80" y2="0" stroke="#fff"/><circle cx="40" cy="40" r="12" fill="none"/><path d="M 10 10 L 30 30"/><text x="386" y="274">CU-ECAD</text><text x="386" y="288">dev-0.0.1</text></svg>`
	outPath := filepath.Join(t.TempDir(), "circuit.svg")
	if err := ExportImageToPath(outPath, "svg", []byte(svgInput), 400, 300); err != nil {
		t.Fatalf("ExportImageToPath svg failed: %v", err)
	}
	saved, err := os.ReadFile(outPath)
	if err != nil {
		t.Fatalf("read exported svg failed: %v", err)
	}
	content := string(saved)
	for _, want := range []string{"<?xml version=\"1.0\"", "<svg", "<line", "<circle", "<path", "<text", "CU-ECAD", "dev-0.0.1", "</svg>"} {
		if !strings.Contains(content, want) {
			t.Fatalf("exported SVG missing %q", want)
		}
	}
	if err := ExportImageToPath(filepath.Join(t.TempDir(), "bad.svg"), "svg", []byte("not svg"), 100, 100); err == nil {
		t.Fatalf("expected error for invalid SVG payload")
	}
}
