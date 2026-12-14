import Topbar from './Topbar';
import Navbar from './Navbar';
import HeroSection from './HeroSection';
import QuickLinks from './QuickLinks';
import StoreBooks from './StoreBooks';
import Footer from './Footer';

const Home = () => (
  <>
    <main>
      <div className="max-md:flex max-md:min-h-svh max-md:flex-col">
        <Topbar />
        <Navbar />
        <HeroSection />
      </div>
      <QuickLinks />
      <StoreBooks featured />
    </main>
    <Footer />
  </>
);

export default Home;
