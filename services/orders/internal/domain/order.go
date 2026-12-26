package domain

import (
	"errors"
	"regexp"
	"strings"
	"unicode/utf8"
)

var ErrInvalidOrder = errors.New("invalid order")
var uuid = regexp.MustCompile("(?i)^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$")

type Item struct {
	Name           string
	Quantity       int64
	UnitPriceCents int64
}

type Order struct {
	RestaurantID string
	CustomerID   *string
	CustomerName string
	Notes        *string
	Items        []Item
}

func validText(s string, limit int) bool {
	return strings.TrimSpace(s) != "" && !strings.ContainsRune(s, 0) && utf8.RuneCountInString(s) <= limit
}

// Total validates the pickup snapshot. The bounds keep every sum within int64.
func (o Order) Total() (int64, error) {
	if !uuid.MatchString(o.RestaurantID) || (o.CustomerID != nil && !uuid.MatchString(*o.CustomerID)) ||
		!validText(o.CustomerName, 120) || len(o.Items) < 1 || len(o.Items) > 100 ||
		(o.Notes != nil && (strings.ContainsRune(*o.Notes, 0) || utf8.RuneCountInString(*o.Notes) > 1000)) {
		return 0, ErrInvalidOrder
	}
	var total int64
	for _, i := range o.Items {
		if !validText(i.Name, 160) || i.Quantity < 1 || i.Quantity > 1000 || i.UnitPriceCents < 0 || i.UnitPriceCents > 100000000 {
			return 0, ErrInvalidOrder
		}
		total += i.Quantity * i.UnitPriceCents
	}
	return total, nil
}
