import { faker } from '@faker-js/faker';
import { createInbox, Inbox } from './tempInbox';

export interface TestData {
  firstName: string; lastName: string; fullName: string; username: string;
  email: string; password: string; npMobile: string;
  company: string; website: string; address: string; city: string;
  state: string; zip: string; country: string; dob: string;
  inbox?: Inbox;
}

export const PASSWORD = 'Partner@2026!';

export async function generateTestData(): Promise<TestData> {
  const firstName = faker.person.firstName();
  const lastName = faker.person.lastName();
  const username = `${firstName}.${lastName}${faker.number.int({ min: 100, max: 999 })}`.toLowerCase();

  let email = faker.internet.email({ firstName, lastName }).toLowerCase();
  let inbox: Inbox | undefined;
  
  try {
    inbox = await createInbox(username);
    email = inbox.address;
    console.log(`Disposable inbox: ${email}`);
  } catch (e) {
    console.warn(' Temp inbox unavailable:', (e as Error).message);
  }

  return {
    firstName, lastName,
    fullName: `${firstName} ${lastName}`,
    username, email,
    password: PASSWORD,
    npMobile: '98' + faker.string.numeric(8),
    company: faker.company.name(),
    website: faker.internet.url(),
    address: faker.location.streetAddress(),
    city: faker.location.city(),
    state: faker.location.state(),
    zip: faker.location.zipCode('#####'),
    country: 'Nepal',
    dob: '2005-06-15',
    inbox,
  };
}