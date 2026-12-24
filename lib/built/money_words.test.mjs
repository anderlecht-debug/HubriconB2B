// How often words and headings of an owner's sheet are taken for money, and how often money is missed (lib/built/figures.js saysMoney, headsMoney). All
// invented, the way shops write them. What is ordinary and hidden stops somebody's work; what is money and missed is read by somebody who may not see it.
import test from "node:test";
import assert from "node:assert/strict";
import { headsMoney, holdsFigures, plainlyCounts, saysMoney } from "./figures.js";
import { hiddenOf } from "./hidden.js";

const lines = (s) => s.trim().split("\n").map((x) => x.trim()).filter(Boolean);
/** Notes, places, sizes, part numbers, days, telephone numbers and counts. None is money. */
const ORDINARY = lines(`
call before 7
2 pallets short
Bay 12
rack 4, shelf 3
12 cad drawings
CAD rev 3
see drawing 1042-B
Lou 555-0142
ext. 214
4 euro pallets
EUR 6 pallet
won't fit door 5
won 3 of 5 bids
3 bids out
paid in 2025
paid 6/12
paid net 30
net 30
net 45 days
2% 10 net 30
paid by check 1042
paid on 3/14/2026
price list 2026
price good until 6/30
pricing meeting 2 pm
quote 1042
quote #2217
quoted 3 times
quote sent 5/12
quote expires in 30 days
cost code 4410
cost center 200
charge 14 from the furnace
charge battery 8 hours
charge the 2 forklifts
rate 12 parts an hour
feed rate 0.25
scrap rate 2.5%
fee waived 2024
deposit slip 3
deposit layer 0.05 mm
due 6/30
due in 10 days
due week 24
balance 4 wheels
balance due 7/1
sold 12 units
sold 3, hold 2
sell by 2026-09-01
sells about 40 a month
bought 6 in May
bought from Dana 2023
worth a call, 2 left
bill of lading 77120
billed 5/1
bill to suite 300
invoice 90210
invoiced 5/3
agreed on 3 trucks
agreed 4/12 with Dana
ask Rand 2 pm
Rand 20
Yen 5
Frank, 5 Rand Ave
5 kr rolls
10 kr tape
R 20
R-134a, 2 lb
R12 tires
M$8
Bay A$1
$B$2
=$B$2
Part $12-A
RS485 cable 20 ft
RS 232 port
Rs 422
class 8 grade
grand total 14
Grand Rapids 2 stops
2 grand pianos
5 gal pails
7 pounds of nails
12 lb test
45 lb
1.25 in pipe
0.75 x 2.50
2.50 ft
12.50 lb
3.25 in OD
1,200 ft
1,200 units on order
10,000 hours
2,400 lb each
1,500 psi
48.50 hrs
7.5 hours
8.25 hours a week
4.50 days
0.035 wire
4.25 x 6
25.40 mm
12.00 oz
6.25 kg
6.25 kg each
2.75 gal per batch
SN 45120.10
v2.10
rev 1.02
ver 3.25
IP 10.0.0.12
section 4.10
12:30
7.30 am
8.15 start
06.12.2026
6.12.26
50/50 split
3/4 oak
#4 rebar
40 ft trailer
53' dock 2
hold 2 for Ines
hold until 6.15
order 6 more
reorder at 20
min 12, max 48
12 each
2 each
each box holds 24
24 per box
6 per case
40 per pallet
1 per person
3 a day
2 a week
500 a month
20 pieces a bag
15 min each
1.50 min each
2.25 hours each
0.25 hr per part
1.75 hrs per unit
12.25 ft per roll
3.50 lb per box
35.00 lb/box
1.20 lb/ft
4.10 in/min
4.25 in each
99.95% pure
2.50% moisture
98.6 F
72.50 F
room 4, 72 degrees
ph 7.20
size 10.50 shoe
11.50 wide
925 sterling silver
18k gold
5k run Saturday
10k resistor
24K rolls
2K primer
3 bucks in the freezer
5 buck boards
Peso 45 kg
peso neto 12 kg
cents sign key 4
5 cent washers
penny nails 16d
8d nails
zip 60601
PO 7319
PO 7319.42
SO-10452.01
job 1042.05
lot 24.0612
route 66
won the 2 jobs
Zar 4
Inr 2
Kes 3
Mark 3
pound sign 2
lost?? ask Dana 2
do not use, crack 2 in
moved to shed 3
loaned to Pat 4/2
warranty 5 years
expires 2027
model 1200
model 3.20
HP 1.50
1.50 hp motor
3.75 amps
110.00 volts
page 2.10
ISO 9001
ASTM A36 0.25
torque 45.00
torque to 45.00 ft-lb
gap 0.10
offset 12.75
cut at 45.00
pull 3 for Heron job
2 coats, 4 hours apart
8 bags at 60 lb
12 sheets at 40.50 lb
4 at 12.25 in
6 at 2.50 hours
total 48
total 42.50 lb
total 12.75 hours
total length 96.50
balance 12.50 ft left
sold 12.50 ft
bought 2.75 tons
charged 4.50 hours
due 12.50 tons Friday
agreed 7.30 pickup
paid 7.50 hours
proof 45 min at 80
bake 12.50 min
flour 22.50 lb, water 14.25
2 dozen each day
hydration 68.5
starter fed 7.15
4 trays per rack
6.50 in pans
cut 24 at 8.75 ea side
5 yd topsoil
1.5 cu yd each
pot size 3.50
zone 5, plant after 5/15
spacing 18.00
2.50 cal maple
8-10 ft B&B
sku 40.1022
vinyl 24.00 wide
48.00 x 96.00
kerf 0.12
3 coats poly 1.25 mil
door 14.75 x 28.50
offcut 11.25
bin 12.04
hinge 110.00 deg
blum 71B3550
runs 45 an hour
does 120 per hour
mash 152.00 F
OG 1.05
FG 1.01
abv 5.25%
hops 2.50 oz at 60
keg 15.50 gal
tank 3 at 34.50
yarn 40/2
60.00 in wide
warp 1,200 ends
bolt 45.50 yds left
shrink 3.50%
gauge 12.00
tap M6x1.00
bore 1.25, ream to 1.26
tol +/- 0.05
speed 1,200 rpm
insert CNMG 432
lot of 500, 250 done
sold out, 12 on order
due back 14 June
balance of 40 ships Monday
half paid, see Jo
paid in full 5/9
cost sheet rev 3
price tag missing on 4
bid due 4/18
bid 14 of 20 sent
quote was for 12 units
quoted for 500 pcs
quoted lead time 6 weeks
rate this 4 of 5
fee applies after 30 days
total of 14 boxes
total 6 on hand
credit check 4/1
tax cert expires 2027
invoice to Heron 14
ship 4.25 Friday
deliver 10.30
delivery 4 of 6
delivery 7/14 at dock 3
freight class 85
freight 2 pallets
labor 6 men
labor 3.5 days
shipping 12 cartons
unit 4.02
apt 12.05
5.00 star review
serial 100.2204
won't run over 85.00
heat lot 4,410
stock 1,250
weighs 1,250 lb
holds 3,000 lb
capacity 2,000
count 1,040 good
worth redoing 2
costs time, 2 days
charge code 45
charged 45 min
charged 2 batteries
sells fast, order 40
sold as 4 packs
bought 2, need 6
2 for the Pine job
4 for Jo, 6 for Al
$ sign 2 broken on register
dollar bin 4
euro hinge 35 mm
Euro 6 truck
pound 4 pins
pesos box 2
mark up 12 parts
marked down 4/2
frank 12
crown 12 bed
franc 2 flour
won 12 awards
real wood 3
yen print 4
glaze fired cone 6
kiln 2 at 1,945 F
clay 25 lb box
shelf 14.50 tall
mug 12.00 oz
set of 4 bowls
thread 10-32
mill to 0.75
5 ea bolts, 5 ea nuts
12 ea per set
2.00 ea way
leather 3.50 oz
hide 22.5 sq ft
belt 1.50 wide
38 waist
strap 1.25 x 48.00
lens 50.00 mm
frame 52-18-140
diopter 2.25
cyl 0.75 axis 180
coffee 12.50 kg
roast 14.25 min
lot 7,220
bag 5.00 lb
boxes 1,000 ct
labels 4.00 x 6.00
reel 2,500 pcs
reflow 245.00 C
R14 10k 0.05
C3 0.10 uF
board rev 4.10
ticket 55.02
Al owes me 2 sheets
Jo owes 4 days
paid leave 3 days
paid for 2 of 5
costs nothing, 4 in stock
priced on 5 May
priced in 2024
charge 3 out of 5
free, 2 per customer
rate limit 100
flat rate box 4
postage due 2 stamps
tax form 1099
tax form 941
budget meeting 5/2
credit app 2 pages
credit memo 1042
check 7319
total loss 2 pallets
total weight 1,250 lb
shipping dept ext 45
delivery window 8 to 10
due 5
balance sheet 2025
a grand opening 5/2
buck slip 4
buckskin 5
cad 14
CAD station 3
5 cad files
Euro pallet 3
kr 5
won 3
rand 5
hr dept 4
apt 4 per floor
4.50 per 100 gal mix
2.25 per side
1.75 a turn
ring 14 needs new seal
pump 3 leaks at 40.00 psi
filter 20x25x4
pull from bin 7.14
tie to beam 12
left msg 4/3 w/ Ana
Ana out til 5/9
gate code 4471
2 keys at front desk
trailer 48 ft, no liftgate
needs 3 straps
driver 2 of 2
cut list p. 14
2 more coats
sand to 220
stain #14 walnut
humidity 42.50
filled 3.25 of 5
12 lf short
6 pcs scrap
rework 4, ok 38
first article ok 4/2
cert in file 22.114
heat 88421-B
harden to 58
runout .002
shim 0.015
rotate at 2,500 miles
oil 5W30
5,250 hours on it
tires 11R22.5
plate TX 44K
insp due 11/30
45 min drive
hole pattern 4.50 bc
bolt circle 6.00
2 yr warranty
batch 14 failed, redo
sample 3 sent to lab
ph 6.80, ec 1.40
harvest 120 bins
hive 14 split
2 frames brood
queen from 2025
light 14 hrs a day
seed lot 77.01
40 plugs a tray
crew of 4 at 7
job 14 on hold
see email 5/12 from Ravi
rates 5 of 5
quote him next week, 3 sizes
customer paid shipping, 2 boxes
priced ok 4/4
no charge, 3 extras
costs double 2 days
invoice when all 6 ship
deposit in by 5/1
bill 2 hours to job 14
cash only, 2 lots
`);
const MONEY = lines(`
$73.19
$73
$ 73.19
-$40
($12.50)
US$45
C$45.50
CA$45
$45 CAD
45 CAD
45.50 cad
EUR 45,50
45 EUR
45,00 €
€45
£73
73 GBP
¥7000
₹500
Rs 500
Rs. 1,200
40 zł
CHF 73
73 USD
usd 73
73 dollars
73 bucks
45 quid
45 pesos
75 cents
75¢
$1.2k
$4K
$.45
$45/hr
73.19/hr
73.19 / hour
73.19 an hour
4.25 per lb
4.25/lb
4.25/ft
4.25 a foot
12.50 ea
12.50 each
@ 4.25
@ 4.25 ea
@4.25
2 @ 12.50
3 x $45
quoted 7319.42
quoted at 7,319
quote was 7319.42
quoted us 12.50
bid 7,319
bid: 7,319.42
cost 7319.42
costs 45
cost: 45
cost us 1,200
cost me 900
price 45
price is 45.50
price: 12
paid 45
paid 1,200
paid Lou 45.00
paid 45.00 cash
we pay 12.75
owes 1,400
owes us 350
still owed 1,400
deposit 500
deposit of 1,000
deposit 500.00 received
fee 25
charge 45 for delivery
charged 85.00
charged them 1,250
sold for 1,250
sold at 45.50
sells at 19.99
bought for 85.00
bought at 1,200
worth 5,000
refund 45.00
refunded 45.00
discount 12.00
balance 1,450.00
balance due 1,450.00
1,450.00 due
invoice total 1,450.00
total 1,450.00
total: 88.40
7 grand
7 grand for the lot
45.-
1.200,50 €
1,200.00
wages 22.50
rate 45.00
rate 45/hr
45/hr
45 an hour
45 per hour
12 a foot
4 for $20
after the $940 deposit
$75 a day
Lou wants $500 more
new price 48.75
was 45.00 now 48.75
48.75 net
48.75 plus freight
freight 125.00
labor 350.00
flour went to 22.50 a bag
$18/tray
18.00 per tray
18.00/dozen
cost 1,140 last time
Jo quoted 85.00 for the lot
quoted $85
Al paid 220 cash
we paid 14.75
paid 1,050 down
charging 95 an hour
charged 60.00
60 bucks a yard
topsoil 38.00/yd
38.00 a yard delivered
24.50 wholesale
wholesale 24.50
retail 49.00
retails for 49.00
sale price 39
selling at 39.00
now $39 was $49
set up fee 75
setup charge 75.00
rush fee 50.00
10.50 a sheet
USD 1,200
1200 USD
CAD 1,200
€12,50
12,50 EUR
12,50 €/m
£4.50 each
¥120,000
₹ 2,500
Rs. 850/-
R$ 120,00
AU$60
A$60.00
NZ$ 45
CHF 1'200
300 dollars
three at 12.50 each
5 @ 12.50
@ 12.50 per
deposit 250 paid
50% deposit 1,250.00
owes 85.00 still
Heron owes 1,250
balance 640.00
640.00 balance
final 1,875.00
1,875.00 total
COD 214.60
tax 14.20
incl. tax 214.60
freight 85.00
shipping 22.40
labor 65/hr
labor 65.00/hr
65.00 per hr
labor @ 65.00
job came to 1,875.00
3 grand
3 grand deposit
12.-
15.00 off
credit 45.00
bill was 412.80
budget 5,000
under $500
about $1,500
$2.5k
$3M
$ 1,200.00
(1,200.00)
-1,200.00
100.00 min order $
tip $20
20$ tip
20 $
18 cents each
18¢ ea
$0.18
.18 cents
each 12.50
12.50 / ea
45.00 each way
raw 14.10 finished 22.00
asks 1,450.00
offered 900
offered $900
1,450 obo
firm at 1,450
knocked off 50.00
saved 120.00
charge extra 15.00
extra 15.00 for gold
add 45.00
less 10.00
reg 24.99
was 24.99
24.99 plus tax
24.99 msrp
price went up to 26.50
price drop 24.00
costing 14.10
cost now 14.10
cost was 13
$14.10/ea
14.10/ea
14.10 per hundred
$1,450 firm
paid me back 40
paid 14.10 per lb
Heron paid 412.80
invoice 412.80
invoiced 412.80
billed at 65.00
45 euro
45 euros
€ 45
45 dollar deposit
45 USD deposit
five at 45 USD
45usd
USD45
45 cents
0.45 cents
2.5 grand
$45ea
$45x12
12x$45
$45-$60
$45 to 60
45.00-60.00 ea
Ravi quoted $412
412.80 from Ravi
quote came in at 412.80
$14 more per unit
up $2 since May
2.15/lb
2.15 per pound
$2.15/lb delivered
copper 4.80/lb
diesel 4.19/gal
18.50 per hour
18.50/hr
pays 18.50
price 14.20 each
their price 14.20
our cost 9.80
9.80 cost
sell at 14.20
sold 4 for 60.00
deposit $200 paid
paid $200 on 5/1
owes $85
balance $412.80
bal 412.80
total due 412.80
1,412.80
12,000 dollars
12k dollars
$12K job
around $900
<$50
$45 min
2/$5
€85 delivered
85 EUR ex works
CAD 412.80
412.80 CAD
$412 CAD
£85 + VAT
charge them 85
fee is 35
restock fee 35.00
late fee 25
discount 25.00
credit due 25.00
`);
/** [heading, what stands under it] */
const cut = (s) => lines(s).map((l) => { const [h, v] = l.split("|"); return [h.trim(), v.split(";").map((x) => x.trim())]; });
const PLAIN_HEADS = cut(`
Qty | 12; 40; 7
Each | 12; 4
Per box | 24; 12
Bay | 4; 12.5
Size | 4.25; 6.50
Length | 96.50; 48.00
Weight | 12.50; 8.75
Total weight | 120.50; 88.25
Total | 14; 9
Total hours | 7.50; 8.25
Hours | 7.50; 8.00
Hours paid | 7.50; 8.00
Paid hours | 40.00; 38.50
Paid | yes; no
Paid | 6/12/2026; 6/14/2026
Paid on | 6/12/2026; 6/14/2026
Date paid | 6/12; 6/14
Paid by | Lou; Dana 2
Check no | 1042; 1043
Quote | Q-1042; Q-1043
Quote no | 1042; 1043
Quote # | 1042; 1043
Quote sent | 5/12; 5/14
Quoted by | Lou; Dana
Quotes out | 3; 4
Quote valid until | 2026-08-01
Price list | 2026; 2025
Price updated | 2026-05-01
Price checked by | Lou 2
Price code | 14; 22
Cost code | 4410; 4420
Cost center | 200; 300
Costco item no | 11204
Rate code | 4; 7
Feed rate | 0.25; 0.30
Scrap rate | 2.50; 3.75
Fill rate | 98; 97
Heart rate | 72; 80
Pay period | 12; 13
Pay grade | 4; 5
Pay type | hourly 1; salary 2
Charge no | 14; 15
Charge time | 8; 6
Charged on | 6/12
Fee code | 3; 4
Tax ID | 884120
Tax exempt | yes; no
Tax % | 8.25; 6.00
Discount % | 10; 15
Markup % | 35; 40
Margin % | 22.50; 31.00
Discount | 10%; 15%
Deposit date | 6/12
Deposit received | yes; no
Amount | 4; 12; 30
Amount left | 4; 12
Amount (lb) | 12.50; 8.25
Value | 4; 5
Net weight | 12.50; 8.75
Net | 12; 14
Gross lb | 120.50; 99.25
Balance | 4; 12
On hand | 45; 12
Min | 12; 6
Reorder at | 20; 40
Sale | yes; no
Sales rep | Lou 2; Dana
Sold | 12; 4
Sold on | 6/12/2026
Sold to | Heron 2; Larch
List | 4; 5
Material | 1018 CRS; 304 SS
Labor hours | 4.50; 3.25
Freight | 2 pallets; 1 pallet
Freight class | 70; 85
Invoice | 90210; 90211
Invoice no | 90210; 90211
Invoiced | yes; 5/3
Bill of lading | 77120
Budget hours | 40; 60
Rent start | 2026-06-01
Rental | R-14; R-15
Rent out | 14; 12
Euro pallets | 4; 6
CAD file | 1042; 1043
CAD rev | 2; 3
Peso (kg) | 45; 50
Pounds | 45; 50
Lb each | 4.50; 3.25
Hours each | 1.50; 2.25
Time spent | 45; 60
Days spent | 4; 6
Phone | 555-0142; 555-0143
Notes | Rack 5; 2 stops
Terms | net 30; net 45
Job | 1042; 1043
Drawing | 14.02; 14.03
Torque | 45.00; 60.00
Temperature | 72.50; 68.00
Moisture rate | 12.50
Growth rate | 2.50
Success rate | 98
Turns | 4; 6
Cuts per sheet | 6; 8
Parts per hour | 120; 90
Count | 12; 14
Batch | 24.06; 24.07
Thickness | 0.25; 0.50
Buyer | Lou; Dana 2
Supplier | Larch 2; Heron
Customer PO | 7319; 7320
Costume size | 10; 12
Priced? | yes; no
Rate it 1 to 5 | 4; 5
Retail store no | 14; 22
Wholesale accounts | 14; 22
Yield | 22; 24
Proof time | 45; 60
Pan size | 9.00; 8.50
Zone | 5; 6
Pot | 3.50; 4.50
Caliper | 2.50; 3.00
Height | 8.50; 10.25
Width | 24.00; 30.00
W x H | 14.75 x 28.50
Kerf | 0.12
Sheets | 12; 4
Sheets each | 1.50; 2.25
OG | 1.05; 1.06
Temp F | 152.00; 154.00
Gallons | 15.50; 7.75
Rate (gpm) | 12.50; 14.00
Spindle speed | 1200; 900
Tolerance | 0.05; 0.10
Lead time | 6; 8
Quoted lead time | 6; 8
Quoted qty | 500; 250
Cost sheet | 14; 15
Price tag | yes; 4
Priced by | Jo; Al 2
Paid with | check 104; card
Payment terms | net 30; net 45
Payment method | card 2; check
Fee type | 2; 3
Rate class | 4; 5
Labor days | 3.50; 2.00
Men | 3; 4
Total men | 3; 4
Total qty | 12; 40
Total boxes | 12; 40
Total sq ft | 120.50; 88.25
Value stream | 3; 4
Sale date | 4/12; 4/15
Sold qty | 12; 40
Selling season | spring 2
Net 30? | yes; no
Listing | 12; 14
Each box | 12; 24
Per day | 45; 60
Per hour | 45; 60
Balance qty | 12; 4
Extended warranty | 2 years; 5 years
Credit terms | 30; 45
Bid date | 4/18
Bid no | 14; 15
Bids | 3; 4
Estimate no | 1042; 1043
Estimated hours | 4.50; 6.25
Estimator | Jo; Al
Invoice date | 4/12
Invoices | 3; 4
Charge weight | 120.50; 99.00
Batch charge | A14; A15
Star rating | 4.50; 5.00
Rating | 4.50; 5.00
Score | 88.50; 91.25
Pay week | 14; 15
Payload | 2000; 3000
Freight carrier | Larch 2
Freight bill no | 77120
Shipping weight | 12.50; 8.75
Shipping days | 3; 5
Material thickness | 0.25; 0.50
Material code | 14.02
Buy qty | 12; 40
Buy from | Larch; Heron 2
Profit center | 200; 300
Retail packs | 12; 4
Taxable | yes; no
Tax zone | 4; 5
Rent-a-crane days | 3
Discount code | 14; SPRING5
Deposit slip | 104; 105
Commission no | 14
Commissioned | 2024; 2025
Money order no | 10442
Cash drawer | 1; 2
Dollar bin | 4; 5
Pounds each | 4.50; 3.25
Cent. pump | 12; 14
Currency | USD; CAD
Cone | 6; 10
Glaze | 14; 22
Weight each | 12.50; 3.25
Oz | 12.00; 16.00
Hide sq ft | 22.50; 18.25
Lens | 50.00
Power | 2.25; 1.75
Axis | 180; 90
Roast loss % | 14.50
Roast rate | 14.50; 12.25
Batch size | 12.50; 25.00
Reel qty | 2500
Rev | 4.10; 4.20
Quote rev | 2; 3
Quote ref | 1042
Quote by date | 5/2
Price rev | 2; 3
Price effective | 5/1/2026
Price good for days | 30; 60
Cost type | 2; 3
Cost method | 1; 2
Costed by | Al 2
Costed | yes; no
Rate sheet | 14
Rated load | 1250; 2000
Rated psi | 150; 300
Charge density | 1.25
Refrigerant charge (lb) | 4.50; 6.25
Charge voltage | 14.40
Discount level | 2; 3
Sales order | 1042; 1043
Sales qty | 12; 4
Sale no | 14
Units sold | 12; 4
Sold last week | 12; 4
Buy | 12; 4
Total each week | 12; 40
Total units | 12; 40
Labor grade | 4; 5
Labor code | 14; 22
Labor min | 12.50; 8.25
Rent space | 14; 15
Tip size | 0.40; 0.60
Tip | 0.4; 0.6
Fee paid by | Al; Jo
Invoice sent | 5/2
Value added | yes; no
P value | 0.05; 0.10
Set value | 45.00; 60.00
Net 30 | yes; no
Net qty | 12; 4
Gross weight | 120.50; 88.25
Balance (ft) | 45.50; 12.25
Extension | 45; 214
Bid open | 5/2
Bid qty | 500; 250
Seal | 14; 22
Psi | 40.00; 85.50
Filter | 20x25x4
Straps | 3; 4
Gate code | 4471
Humidity | 42.50; 44.00
Filled | 3.25; 5.00
Scrap | 6; 2
Rework | 4; 1
Hardness | 58; 60
Runout | 0.002
Miles | 2500; 5250
Hours on it | 5250
Next service at | 2750; 5500
Plate | 44; 52
pH | 6.80; 7.10
EC | 1.40; 1.60
Bins | 120; 90
Frames | 2; 3
Light hrs | 14.00; 16.00
Crew | 4; 5
Start | 7; 8
Stop | 3.30; 4.00
Lbs shipped | 412.50; 88.25
Tare | 12.50; 12.50
Ticket | 5512; 5513
Order total qty | 14; 40
Each day | 4; 5
Rate of fall | 0.25
Flow | 12.50; 9.75
Std hrs | 1.25; 0.50
Actual hrs | 1.50; 0.75
Setup | 45; 30
Setup min | 45; 30
Run | 2.50; 3.25
Run rate | 12.50; 9.00
Efficiency | 98.50; 91.00
Paid lunch | yes; no
Pay day | 15; 30
Cost approved by | Ravi 2
Price sheet no | 14
Sale tag | 14; 15
Bill to | Heron 2; Larch
Billed hours | 4.50; 3.25
Bill weight | 120.50; 88.00
Charge no. / lot | 14; 15
List no | 4; 5
Estimate date | 5/2
Deposits due | 5/2
Terms days | 30; 45
`);
const MONEY_HEADS = cut(`
Cost | 45; 12
Unit cost | 45.10; 12.00
Cost each | 4; 5
Cost/unit | 4.10; 5
Cost per day | 45; 60
Cost by the yard | 45; 60
Our cost | 45; ask Lou
Material cost | 145; 90
Costs | 45
Price | 45; call
Price each | 4.25; 5
Price/ft | 4.25; 5
Price per month | 45; 60
List price | 45; 60
Price list | 4.25; 5.10
Price break 100 | 4.25; 4.10
Sell price | 45; 60
Selling price | 45
Sale price | 45
Price (USD) | 45
Pricing | 45; 60
Prices | 45-60; 70
Quote | 7319.42; 1200
Quote | emailed; 4500; no
Quote ($) | 45
Quoted | 4500; 900
Quote amount | 4500; 900.00
Rate | 45; 60
Day rate | 450; 500
Hourly rate | 45; 60
Shop rate | 95
Labor rate | 65; 70
Rate/hr | 45
Rate per hour | 45
Rental rate | 45; 60
Pay | 22; 24
Pay rate | 22; 24.50
What we pay | 45/hr; 50/hr
What we charge | 45; 60
What they owe | 450; 90
Owed | 450; 0
Owes | 450; 90
Wage | 22
Hourly wage | 22.50
Salary | 52000
Fee | 25
Fees | 25; 40
Late fee | 25
Delivery charge | 45
Charge | 45.00; 60.00
Charges | 45; 60
Deposit | 500; 250
Deposit paid | 500; 250
Amount paid | 500; 250.00
Paid | 450; 90
Paid so far | 450; 90
Payment | 450; 90
Budget | 4500; 900
Spent | 4500; 900
Spend to date | 4500
Commission | 45; 60
Profit | 45; 60
Markup | 12; 15
Margin | 12.50; 15.10
Landed | 45.10
MSRP | 45
Retail | 45; 60
Wholesale | 22; 30
Rent | 1200
Tax | 4.50; 3.10
Discount | 45.00
Refund | 45.00
Revenue | 45000
Amount | 45.10; 12.00
Amount due | 45.10; 12.00
Amount USD | 45
Amt | 45.10; 12.00
Total | 145.10; 12.00
Total $ | 145; 12
Total cost | 145; 12
Total price | 145; 12
Ext price | 145; 12
Extended | 145.10; 12.00
Line total | 145.10; 12.00
Subtotal | 145.10
Balance due | 145.10; 1200.00
Balance | 145.10; 1200.00
Value | 145.10; 1200.00
Worth | 145.10; 1200.00
Each | 4.25; 5.10
Per ft | 4.25; 5.10
Per lb | 4.25; 5.10
Net | 45.10; 12.00
Sell | 45.10; 12.00
List | 45.10; 12.00
Labor | 350.00; 120.00
Materials | 350.00; 120.00
Freight | 125.00; 80.00
Shipping | 12.50; 8.00
Estimate | 1450.00; 900.00
Bid | 1450.00; 900.00
USD | 45
EUR | 45
CAD | 45
$ | 45
$/hr | 45
$ each | 45
Dollars | 45
Cents | 45
Pesos | 45
£ | 45
Cost? | 45
COST | 45
unit_cost | 45
Cst / price | 45
Precio USD | 45
Last paid | 4.25; 5
Buy price | 45
Buying at | $4.25; 5.10
What it costs us | 14.50; 22
Costs us | 14; 22
Each, cost | 14; 22
Cost ea. | 14; 22
Cost (ea) | 14; 22
Cost per bag | 14; 22
Cost/yd | 14; 22
Cost 2026 | 14; 22
Last cost | 14; 22
Vendor price | 14; 22
Price to us | 14; 22
Price per dozen | 14; 22
Price/doz | 14; 22
Price ea | 14; 22
Retail price | 49; 60
Wholesale price | 24; 30
Retail | 49; 60
Sells for | 49.00; 60.00
We charge | 49; 60
Charge per hr | 95; 110
Hourly | 22.50; 24.00
$/yd | 14; 22
$ per hr | 14; 22
USD each | 14
Total USD | 140
Amount ($) | 14; 22
Quote total | 1850; 900
Quoted price | 1850; 900
Our quote | 1850; 900
Their bid | 1850.00; 900.00
Fee per visit | 75
Setup fee | 75
Setup cost | 75
Tooling charge | 750; 400
Rush charge | 50
Freight cost | 85; 60
Freight $ | 85; 60
Freight charge | 85; 60
Labor cost | 350; 120
Labor $ | 350; 120
Labor/hr | 65.00; 70.00
Material $ | 350; 120
Rent per month | 1200
Monthly rent | 1200
Rental fee | 45; 60
Daily rate | 450
Weekly rate | 900
Overtime rate | 45; 60
Pay per hour | 22; 24
Hourly pay | 22; 24
Gross pay | 880; 960
Net pay | 700; 760
Total pay | 880; 960
Wages | 880; 960
Commission $ | 45
Tips | $45; $60
Sales $ | 4500
Sales tax | 14.20; 8.10
Sales | 4500.50; 900.25
Total sales | 4500.50; 900.25
Invoice total | 214.60; 88.00
Invoice amount | 214.60; 88.00
Amount owed | 214; 88
Balance owed | 214; 88
Balance | 214.60; 88.00
Open balance | 214.60; 88.00
Paid to date | 214; 88
Deposit amount | 250; 500
Budgeted | 5000; 900
Profit $ | 45; 60
Gross profit | 45; 60
Margin $ | 45; 60
Markup $ | 45; 60
Inventory value | 4500.50; 900.25
Value ($) | 45; 60
Worth $ | 45
Replacement cost | 45; 60
Shipping cost | 12; 8
Est. cost | 45; 60
Estimated cost | 45; 60
Cost estimate | 45; 60
MSRP | 49
Sugg. retail | 49; 60
Price incl tax | 49; 60
Price before tax | 49; 60
€ | 45
Preis EUR | 45
Coût € | 45
Ea | 12.50; 3.10
$ ea | 12; 3
Per sq ft | 3.50; 4.10
Asking | 1450.00; 900.00
Offer | 1450.00; 900.00
Their price | 1450; 900
Price paid | 14; 22
Price Heron | 14; 22
Price, Larch | 14; 22
Heron price | 14; 22
Quote Heron | 1450; 900
Heron quote | 1450; 900
Cost Oak | 14; 22
Cost to make | 14; 22
Cost with labor | 14; 22
Cost of clay | 4; 5
Clay cost | 4; 5
COGS | 14.10; 22.00
Overhead | 14.10; 22.00
Bill rate | 65; 95
Billing rate | 65; 95
Charge out | 65; 95
Charge out rate | 65; 95
Rate 1 | 65; 95
Rate OT | 65; 95
Std rate | 65; 95
Per diem | 65; 95
Expense | 14.10; 22.00
Expenses | 14.10; 22.00
Reimburse | 14.10; 22.00
Credit | 14.10; 22.00
Credits | 14.10; 22.00
Debit | 14.10; 22.00
AR | 1450.00; 900.00
Collected | 1450.00; 900.00
Outstanding | 1450.00; 900.00
Past due | 1450.00; 900.00
Total sale | 1450.00; 900.00
Job total | 1450.00; 900.00
Grand total | 1450.00; 900.00
Price USD/lb | 4; 5
Unit $ | 4; 5
Unit price USD | 4; 5
Unit pr. | 4.10; 5.00
Unit | 4.10; 5.00
Cst | 14.10; 22.00
Prc | 14.10; 22.00
Cost per lb | 2.15; 4.80
Copper price | 4.80; 4.75
Diesel/gal | 4.19; 4.25
Hourly wage | 18.50
Their price | 14; 22
Our price | 14; 22
New price | 14; 22
Old price | 14; 22
Price now | 14; 22
2026 price | 14; 22
Price 2025 | 14; 22
Cost @ 100 | 14; 22
Price @ 100 | 14; 22
Price (each) | 14; 22
Price per case of 12 | 14; 22
Cost to us | 9; 14
Supplier cost | 9; 14
Unit Cost ($) | 9; 14
Unit cost (USD) | 9; 14
Avg cost | 9; 14
Total cost of job | 900; 1400
Job cost | 900; 1400
Job price | 900; 1400
Contract price | 900; 1400
Contract amount | 900.00; 1400.00
Amount quoted | 900; 1400
Amount billed | 900; 1400
Billed to date | 900; 1400
Invoiced | 900; 1400
Total billed | 900; 1400
Total paid | 900; 1400
Total owed | 900; 1400
Total due | 900.00; 1400.00
Bal due | 900.00; 1400.00
Restock fee | 35
Fees paid | 35; 40
Fuel surcharge | 35.00; 40.00
Surcharge | 35.00; 40.00
Shipping charged | 35; 40
Labor charge | 350; 400
Labour cost | 350; 400
Payroll | 3500.00; 4000.00
Pay/hr | 18; 22
Sale amount | 350.00; 400.00
Sales total | 350.00; 400.00
Value USD | 45
Resale | 45.00; 60.00
Resale price | 45; 60
Street price | 45; 60
Trade-in value | 450.00; 900.00
`);
/** What is known to go wrong on these, so one more of either is seen. */
const TAKEN = ["3 bucks in the freezer", "cut 24 at 8.75 ea side", "2.00 ea way", "2.25 per side", "1.75 a turn"], MISSED = lines(`
45/hr
45 an hour
45 per hour
12 a foot
was 45.00 now 48.75
100.00 min order $
each 12.50
raw 14.10 finished 22.00
offered 900
knocked off 50.00
saved 120.00
extra 15.00 for gold
add 45.00
less 10.00
was 24.99
price drop 24.00
paid me back 40
412.80 from Ravi
sold 4 for 60.00
85 EUR ex works
`);
test("an ordinary note is hardly ever taken for money, and money is missed only where nothing says it is", () => {
  assert.deepEqual(ORDINARY.filter(saysMoney), TAKEN); assert.ok(TAKEN.length * 50 < ORDINARY.length, `${TAKEN.length} of ${ORDINARY.length}`); assert.deepEqual(MONEY.filter((x) => !saysMoney(x)), MISSED);
});
test("a heading that says money is told from one that has the same word in it", () => {
  assert.deepEqual(PLAIN_HEADS.filter(([h, v]) => headsMoney(h, v)).map((x) => x[0]), []); assert.deepEqual(MONEY_HEADS.filter(([h, v]) => !headsMoney(h, v)).map((x) => x[0]), ["Diesel/gal"]);
});
test("a heading that says money over nothing that reads as a figure is no money, and a table's own name speaks only for figures", () => {
  for (const vs of [["yes", "no"], ["6/12/2026"], ["Q-1042"], ["555-0142"], ["10%"], [""], []]) assert.equal(headsMoney("Quote", vs), false, JSON.stringify(vs));
  assert.equal(headsMoney("Price list 2026", ["4.25", "3.10"], { over: true }), true); assert.equal(headsMoney("Price list 2026", ["2x4", "2x6", "oak"], { over: true }), false); assert.equal(headsMoney("Hours by job", ["4.25", "3.10"], { over: true }), false);
});

/** Two hundred prices hidden in a column, from three dollars to nine thousand and some, as a price list has them, half of them in words. */
const PRICED = Array.from({ length: 200 }, (_, i) => (i % 3 ? Math.round(310 + i * i * 23.7) / 100 : 40 + i * 48)), KINDS = { kinds: { job: { built: true, keyProp: "job", fields: { job: { type: "text" }, rate: { type: "text", cash: "hide" }, note: { type: "text" }, qty: { type: "number", unit: "pieces" } } } }, hidesFromSome: (k, p) => p === "rate", hides: () => false };
const HID = hiddenOf({ shape: KINDS, seat: {}, entries: PRICED.map((n, i) => ({ kind: "job", key: `k${i}`, row: { job: `J${i}`, rate: i % 2 ? n.toFixed(2) : `agreed $${n.toLocaleString("en-US")} with Ana`, note: null, qty: null } })) });
test("an ordinary note or count written beside two hundred hidden prices is hardly ever taken for a copy of one, and a copy is", (t) => {
  const def = KINDS.kinds.job, taken = ORDINARY.filter((x) => HID.holds(def, "note", x)), counts = Array.from({ length: 2000 }, (_, i) => i + 1), same = counts.filter((n) => HID.holds(def, "qty", n));
  t.diagnostic(`${taken.length} of ${ORDINARY.length} notes: ${JSON.stringify(taken)}; ${same.length} of ${counts.length} counts up to 2,000`); assert.ok(taken.length <= 2, JSON.stringify(taken)); assert.ok(same.length <= 40, `${same.length}`);
  const missed = PRICED.flatMap((n) => [`$${n}`, `agreed $${n.toLocaleString("en-US")} with Ana, call first`, `$${n.toFixed(2)} net`, ...(n >= 1000 ? [`agreed ${n.toLocaleString("en-US")} with Ana`] : [])]).filter((x) => !HID.holds(def, "note", x)); assert.deepEqual(missed, []);
});

/** Headings over whole figures. What is no count for sure is asked about, so a count asked about costs one tick, and a price that isn't is read. */
test("a heading over whole figures is plainly a count, or the owner is asked: a count the software was written to is mostly left alone, and no price is read", (t) => {
  const seen = (h, o) => !headsMoney(h, ["7319", "1250"]) && plainlyCounts(h, o), figures = PLAIN_HEADS.filter(([, vs]) => holdsFigures(vs)), asked = (o) => figures.filter(([h, vs]) => headsMoney(h, vs) || !plainlyCounts(h, o)).map(([h]) => h), read = MONEY_HEADS.map(([h]) => h).filter((h) => seen(h));
  t.diagnostic(`${read.length} of ${MONEY_HEADS.length} money headings read; ${asked({ counts: true }).length} of ${figures.length} counts asked about where the software counts them, ${asked().length} where it was placed by hand`);
  assert.deepEqual(read, []); assert.ok(asked({ counts: true }).length <= 26, asked({ counts: true }).join("|")); assert.ok(asked().length <= 48, asked().join("|"));
  for (const h of ["Balance due", "Bid", "Estimate", "PO value", "Freight", "Freight out", "30 days", "Per hour", "Cost this week", "Cash out", "Zorb", "", "2026"]) assert.equal(seen(h), false, h);
  for (const h of ["PO number", "Total stops", "Doors", "On hand", "Weight each", "Drops per truck", "Cost center", "Units sold"]) assert.equal(seen(h), true, h);
  // under a tab or a title about money only what is surely a count is one
  for (const tab of ["Price list", "Invoices", "Customer balances"]) { assert.equal(seen("Doors", { of: [tab] }), false, tab); assert.equal(seen("Pallets", { of: [tab] }), true, tab); }
});
