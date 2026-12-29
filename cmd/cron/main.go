package main

import (
	"strings"
	"time"
	_ "time/tzdata" // WASM has no access to the system time zone database
	"unsafe"

	"github.com/rakunlabs/hardloop"
)

func main() {}

type Cron struct {
	schedules []hardloop.Schedule
}

// crons keeps the instances reachable for the garbage collector, JS holds only the handle.
var (
	crons      = make(map[int32]*Cron)
	lastHandle int32
)

//export createCron
func CreateCron() int32 {
	lastHandle++
	crons[lastHandle] = &Cron{
		schedules: make([]hardloop.Schedule, 0),
	}
	return lastHandle
}

//export freeCron
func FreeCron(handle int32) {
	delete(crons, handle)
}

//export addSpec
func AddSpec(handle int32, specPtr *byte, specLen int32) int32 {
	c := crons[handle]
	spec := ptrToString(specPtr, specLen)

	schedule, err := hardloop.Parse(spec)
	if err != nil {
		return 0
	}

	c.schedules = append(c.schedules, schedule)
	return 1
}

//export cronNext
func CronNext(handle int32, unixSec int64) int64 {
	c := crons[handle]
	t := time.Unix(unixSec, 0)
	next := c.Next(t)
	return next.Unix()
}

//export cronPrev
func CronPrev(handle int32, unixSec int64) int64 {
	c := crons[handle]
	t := time.Unix(unixSec, 0)
	prev := c.Prev(t)
	return prev.Unix()
}

func (c *Cron) Next(t time.Time) time.Time {
	return hardloop.FindNext(c.schedules, t)
}

func (c *Cron) Prev(t time.Time) time.Time {
	return hardloop.FindPrev(c.schedules, t)
}

func ptrToString(ptr *byte, len int32) string {
	if ptr == nil || len == 0 {
		return ""
	}
	// JS frees the memory after the call, so copy it.
	return strings.Clone(unsafe.String(ptr, len))
}
