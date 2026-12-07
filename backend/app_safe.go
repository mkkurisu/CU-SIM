package backend

import (
	"log"
	"runtime/debug"
)

func recoverApp(method string) {
	if r := recover(); r != nil {
		log.Printf("[backend.App.%s] recovered panic: %v\n%s", method, r, debug.Stack())
	}
}
