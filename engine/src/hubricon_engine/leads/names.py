"""Given names, so an owner read off a website is a person and not two capitalised words.

A pattern like "<Two Words>, Owner" also matches "Convenience Store, Owner" and "Fort Worth Zoo,
President"; on the first real Dallas-Fort Worth run (2026-12-04) four of the eleven owners it found were
not people. Hagen opens a call with the owner's first name, so a wrong one costs more than none: an
owner is kept only when the first word is a given name in this list. It is the common given names of
the United States, with the Hispanic, South Asian, Vietnamese, Korean, Chinese, Arabic and African
names common among Texas business owners. A name missing from it loses the owner line, not the lead.
"""

from __future__ import annotations

_NAMES = """
aaron abby abdul abel abigail abraham ada adam adel adrian adriana agnes ahmad ahmed aida aileen aisha
ajay akash al alan alana albert alberto alejandra alejandro alex alexa alexander alexandra alexis alfonso
alfred alfredo ali alice alicia alison allan allen allison alma alonzo alvin amanda amber amelia amir amit
amy ana anand andre andrea andres andrew andy angel angela angelica angelina angie anil anita ann anna
anne annette annie anthony antonio anuj april araceli archie arjun arlene armando arnold arthur arturo
arun asha ashley ashok audrey austin ava avery barbara barry beatriz becky belinda ben benjamin bernard
bernardo bernice beth betty beverly bill billy blake blanca bob bobby bonnie brad bradley brandi brandon
brenda brent brett brian briana bridget brittany brooke bruce bryan bryce byron caleb calvin cameron
camille candace candice cara carl carla carlos carmen carol carole caroline carolyn carrie casey cassandra
catherine cathy cecilia cedric celia cesar chad chandra charlene charles charlie charlotte chase chelsea
cheryl chester chin ching chris christian christina christine christopher christy chuck cindy claire
clara clarence claudia clay clayton clifford clint clinton clyde cody colin colleen connie connor
constance corey cory courtney craig cristina crystal curtis cynthia dale dan dana daniel daniela danielle
danny darin darius darlene darnell darrell darren darryl daryl dave david dawn dean deanna debbie deborah
debra deepak delia delores denise dennis derek derrick desiree devin diana diane dianne diego dinesh dolores
dominic don donald donna dora doris dorothy doug douglas duane dustin dwayne dwight earl eddie edgar
eduardo edward edwin eileen elaine elena eli elias elijah elisa elizabeth ella ellen elliot elsa emily
emma emmanuel enrique eric erica erik erin ernest ernesto esperanza esteban estela esther ethan eugene
eva evan evelyn fahad faisal farah farid fatima felicia felipe felix fernando florence frances francis
francisco frank frankie franklin fred freddie frederick gabriel gabriela gail gary gavin gene george
gerald gerardo gina glen glenda glenn gloria gordon grace grant greg gregory griselda guadalupe guillermo
gustavo gwen hai hamid hank hannah hao harold harris harry harvey hassan hazel heather hector heidi helen
henry herbert herman hilda hoa holly hope howard hugh hugo hung hussein hyun ian imran irene iris irma
isaac isabel ismael ivan jack jackie jacob jacqueline jaime jake james jamie jan jane janet janice
jared jasmine jason javier jay jayesh jean jeanette jeff jeffery jeffrey jennifer jenny jeremy jerome
jerry jesse jessica jesus jill jim jimmy jin jo joan joann joanne joe joel john johnny jon jonathan
jordan jorge jose joseph josh joshua josie joy joyce juan juanita judith judy julia julian julie julio
june justin kamal karen kari karina karl kate katherine kathleen kathryn kathy katie kay keith kelly
ken kendra kenneth kent kevin khalid khanh kim kimberly kirk krishna kristen kristi kristin kristina
kristy kumar kurt kyle lakshmi lan lance larry latoya laura lauren laurie lawrence leah lee leon leonard
leonardo leroy leslie leticia lewis lily linda lindsay lindsey lisa liz lloyd logan lois lonnie lorena
lorenzo loretta lori lorraine louis louise lucas lucia lucy luis luke luz lydia lynda lynn mahesh
mai malik mandy manish manoj manuel marc marcia marco marcos marcus margaret margarita maria marian
marianne marie marilyn mario marion marisa marissa mark marlene marsha marshall martha martin marvin
mary mason mathew matt matthew maureen maurice max megan melanie melinda melissa melvin meredith mia
michael michele michelle miguel mike mildred min minh miriam misty mitchell mohamed mohammad mohammed
molly monica monique morgan muhammad mukesh nadia nam nancy naomi natalie nathan nathaniel neil nelson
nicholas nick nicole nikhil nina noah noel nora norma norman olga oliver olivia omar oscar owen pablo
pam pamela paresh patricia patrick patsy patty paul paula pauline pedro peggy peter phil philip phillip
phuong phyllis pradeep prakash pramod priscilla priya quang rachel rafael rahul raj rajesh rajiv ralph
ramesh ramiro ramon randall randy raquel ravi ray raymond rebecca regina reginald renee rhonda ricardo
richard rick ricky rita rob robert roberta roberto robin rodney rodolfo rodrigo roger rohit roland
ron ronald ronnie rosa rosalinda rose rosemary ross roy ruben ruby rudy russell ruth ryan sabrina sachin
sally salvador sam samantha sameer samuel sandeep sandra sandy sanjay santiago santos sara sarah saul
scott sean sergio seth shahid shane shannon sharon shawn sheila shelby shelly sherri sherry shirley
sidney silvia simon sonia sonya sophia stacey stacy stanley stella stephanie stephen steve steven sue
sunil susan suzanne sylvia tamara tammy tanya tara tariq ted teresa terrence terri terry thanh thao
theodore theresa thomas tiffany tim timothy tina todd tom tommy toni tony tracey traci tracy travis
trent trevor tri trina troy trung tuan tyler valerie vanessa veronica vicente vicki vickie victor
victoria vijay vikram vincent virginia vivian vu wade walter wanda warren wayne wendy wesley whitney
william willie wilson xavier yan yasmin yesenia yolanda yong young yusuf zachary zoe
"""

FIRST_NAMES: frozenset[str] = frozenset(_NAMES.split())


def is_given_name(word: str) -> bool:
    return (word or "").lower().strip(".") in FIRST_NAMES
