package project

import (
	"bytes"
	"encoding/base64"
	"errors"
	"fmt"
	"os"
	"strings"
)

// DecodeDataURL strips a base64 data URL prefix and returns the raw decoded bytes.
func DecodeDataURL(dataURL string) ([]byte, error) {
	idx := strings.Index(dataURL, ",")
	if idx < 0 {
		return nil, errors.New("invalid data URL")
	}
	raw, err := base64.StdEncoding.DecodeString(dataURL[idx+1:])
	if err != nil {
		return nil, err
	}
	if len(raw) == 0 {
		return nil, errors.New("empty image payload")
	}
	return raw, nil
}

// WrapJPEGAsPDF embeds a JPEG image inside a single-page A4 landscape PDF 1.4 document.
func WrapJPEGAsPDF(jpegData []byte, imgW, imgH int) ([]byte, error) {
	if len(jpegData) == 0 || imgW <= 0 || imgH <= 0 {
		return nil, errors.New("invalid JPEG image dimensions or payload")
	}
	pageW, pageH := 841.89, 595.28
	if imgH > imgW {
		pageW, pageH = 595.28, 841.89
	}
	const margin = 24.0

	maxW := pageW - 2*margin
	maxH := pageH - 2*margin
	scale := maxW / float64(imgW)
	if hScale := maxH / float64(imgH); hScale < scale {
		scale = hScale
	}
	drawW := float64(imgW) * scale
	drawH := float64(imgH) * scale
	x := (pageW - drawW) / 2.0
	y := (pageH - drawH) / 2.0

	content := fmt.Sprintf("q\n%.2f 0 0 %.2f %.2f %.2f cm\n/Im0 Do\nQ\n", drawW, drawH, x, y)

	var buf bytes.Buffer
	buf.WriteString("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n")
	offsets := make([]int, 6)

	writeObj := func(id int, body string) {
		offsets[id] = buf.Len()
		fmt.Fprintf(&buf, "%d 0 obj\n%s\nendobj\n", id, body)
	}

	writeObj(1, "<< /Type /Catalog /Pages 2 0 R >>")
	writeObj(2, "<< /Type /Pages /Kids [3 0 R] /Count 1 >>")
	writeObj(3, fmt.Sprintf(
		"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 %.2f %.2f] /Resources << /XObject << /Im0 5 0 R >> >> /Contents 4 0 R >>",
		pageW, pageH,
	))
	writeObj(4, fmt.Sprintf("<< /Length %d >>\nstream\n%sendstream", len(content), content))

	offsets[5] = buf.Len()
	fmt.Fprintf(&buf,
		"5 0 obj\n<< /Type /XObject /Subtype /Image /Width %d /Height %d /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length %d >>\nstream\n",
		imgW, imgH, len(jpegData),
	)
	buf.Write(jpegData)
	buf.WriteString("\nendstream\nendobj\n")

	xrefPos := buf.Len()
	buf.WriteString("xref\n0 6\n0000000000 65535 f \n")
	for i := 1; i <= 5; i++ {
		fmt.Fprintf(&buf, "%010d 00000 n \n", offsets[i])
	}
	fmt.Fprintf(&buf, "trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n%d\n%%%%EOF\n", xrefPos)
	return buf.Bytes(), nil
}

// PrepareSVGPayload validates vector SVG content and ensures an XML header is present.
func PrepareSVGPayload(raw []byte) ([]byte, error) {
	trimmed := strings.TrimSpace(string(raw))
	if trimmed == "" || !strings.Contains(trimmed, "<svg") || !strings.Contains(trimmed, "</svg>") {
		return nil, errors.New("invalid SVG payload")
	}
	if !strings.HasPrefix(trimmed, "<?xml") {
		trimmed = "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n" + trimmed
	}
	return []byte(trimmed + "\n"), nil
}

// ExportImageToPath writes PNG, JPG, SVG, or JPEG-wrapped PDF bytes to disk.
func ExportImageToPath(path, format string, raw []byte, imgW, imgH int) error {
	if format == "pdf" {
		pdfBytes, err := WrapJPEGAsPDF(raw, imgW, imgH)
		if err != nil {
			return err
		}
		return os.WriteFile(path, pdfBytes, 0644)
	}
	if format == "svg" {
		svgBytes, err := PrepareSVGPayload(raw)
		if err != nil {
			return err
		}
		return os.WriteFile(path, svgBytes, 0644)
	}
	return os.WriteFile(path, raw, 0644)
}
