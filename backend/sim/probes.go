package sim

import (
	"fmt"

	"github.com/mkkurisu/cu-sim/backend/models"
)

type probeNode struct {
	comp models.Component
	root int
	tags map[string]bool
}

// validateScopeProbes checks oscilloscope channel and ground probes for unsafe or reversed wiring.
func validateScopeProbes(p models.Project, topo TopologyResult) *models.ShortCircuitInfo {
	var channels []probeNode
	var grounds []probeNode

	for _, c := range p.Components {
		if c.Type != "scope_probe" && c.Type != "scope_gnd" {
			continue
		}
		roots := topo.PinRoots[c.ID]
		tagList := topo.PinNetTags[c.ID]
		if len(roots) == 0 || len(tagList) == 0 {
			continue
		}
		tags := tagList[0]
		node := probeNode{comp: c, root: roots[0], tags: tags}

		if c.Type == "scope_gnd" {
			grounds = append(grounds, node)
			if tags["DC+"] || tags["VCC"] || tags["+"] {
				return &models.ShortCircuitInfo{
					Active:  true,
					Message: fmt.Sprintf("Osiloskop Prob Hatası: DC devrede ters polarite! GND/REF probu (%s) pozitif (+) uca bağlanamaz.", c.Label),
				}
			}
			if hasPhaseTag(tags) {
				return &models.ShortCircuitInfo{
					Active:  true,
					Message: fmt.Sprintf("Osiloskop Prob Hatası: GND/REF probu (%s) doğrudan faza bağlanamaz! Nötr (N) veya Toprak (PE) hattına bağlayın.", c.Label),
				}
			}
			continue
		}

		channels = append(channels, node)
		if tags["DC-"] || tags["-"] {
			return &models.ShortCircuitInfo{
				Active:  true,
				Message: fmt.Sprintf("Osiloskop Prob Hatası: DC devrede ters polarite! Kanal probu (%s) negatif (-) / GND uca bağlanamaz.", c.Label),
			}
		}
		if tags["N"] || tags["PE"] || tags["GND"] {
			return &models.ShortCircuitInfo{
				Active:  true,
				Message: fmt.Sprintf("Osiloskop Prob Hatası: Kanal probu (%s) doğrudan Nötr/Toprak hattına bağlı! Bir faz veya sinyal düğümüne bağlayın.", c.Label),
			}
		}
	}

	for _, ch := range channels {
		for _, g := range grounds {
			if ch.root == g.root {
				return &models.ShortCircuitInfo{
					Active:  true,
					Message: fmt.Sprintf("Osiloskop Prob Hatası: %s ve %s probları aynı düğüme bağlı!", ch.comp.Label, g.comp.Label),
				}
			}
		}
	}

	return nil
}
