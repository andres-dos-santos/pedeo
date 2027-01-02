package domain

import (
	"errors"
	"regexp"
	"strings"
	"unicode/utf8"
)

var ErrInvalidOrder = errors.New("invalid order")
var uuid = regexp.MustCompile("(?i)^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$")
var postalCode = regexp.MustCompile("^[0-9]{8}$")
var stateCode = regexp.MustCompile("^[A-Z]{2}$")

func ValidUUID(id string) bool {
	return uuid.MatchString(id)
}

type Item struct {
	Name           string
	Quantity       int64
	UnitPriceCents int64
}

type Delivery struct {
	Street       string
	StreetNumber string
	Neighborhood string
	City         string
	State        string
	PostalCode   string
	FeeCents     int64
}

func (d Delivery) valid() bool {
	return hasText(d.Street) && hasText(d.StreetNumber) &&
		hasText(d.Neighborhood) && hasText(d.City) &&
		stateCode.MatchString(d.State) && postalCode.MatchString(d.PostalCode) &&
		d.FeeCents >= 0 && d.FeeCents <= 100000000
}

type Order struct {
	RestaurantID string
	CustomerID   *string
	CustomerName string
	Notes        *string
	Items        []Item
	Delivery     *Delivery
}

func hasText(s string) bool {
	return strings.TrimSpace(s) != "" && !strings.ContainsRune(s, 0)
}

func validText(s string, limit int) bool {
	return hasText(s) && utf8.RuneCountInString(s) <= limit
}

// Total includes the delivery fee once per restaurant order.
func (o Order) Total() (int64, error) {
	if !ValidUUID(o.RestaurantID) || (o.CustomerID != nil && !ValidUUID(*o.CustomerID)) ||
		!validText(o.CustomerName, 120) || len(o.Items) < 1 || len(o.Items) > 100 ||
		(o.Notes != nil && (strings.ContainsRune(*o.Notes, 0) || utf8.RuneCountInString(*o.Notes) > 1000)) {
		return 0, ErrInvalidOrder
	}
	var total int64
	if o.Delivery != nil {
		if !o.Delivery.valid() {
			return 0, ErrInvalidOrder
		}
		total = o.Delivery.FeeCents
	}
	for _, i := range o.Items {
		if !validText(i.Name, 160) || i.Quantity < 1 || i.Quantity > 1000 || i.UnitPriceCents < 0 || i.UnitPriceCents > 100000000 {
			return 0, ErrInvalidOrder
		}
		total += i.Quantity * i.UnitPriceCents
	}
	return total, nil
}
