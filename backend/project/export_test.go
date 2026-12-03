package project

import (
	"bytes"
	"encoding/base64"
	"path/filepath"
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
